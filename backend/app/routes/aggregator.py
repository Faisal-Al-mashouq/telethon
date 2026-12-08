"""The MCP tool contract over HTTP, for an aggregator's agent or portal.

A bearer token from `AGGREGATOR_TOKENS` names the aggregator, and every route only sees that
aggregator's cases: someone else's case answers exactly like a missing one. Customers' names and
phones are masked. Every successful call is written to the MCP log, like the simulated agent's,
except a read that repeats one already logged in the last REPEAT_READ_MS.
"""

import hmac
import logging
from collections.abc import Generator
from contextlib import contextmanager
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.domain import engine
from app.domain.commands import NonBlankText, Note
from app.domain.content import content
from app.domain.types import (
    AggregatorCase,
    AggregatorCaseStatus,
    CamelModel,
    DemoData,
    Evidence,
    Locale,
    Localized,
    McpTool,
    PeerComparison,
    ThreadMessage,
    Verdict,
)
from app.logs import fields
from app.privacy import mask_name, mask_phone
from app.settings import SettingsDep
from app.store import StoreDep

logger = logging.getLogger(__name__)

_bearer = HTTPBearer(auto_error=False, description="An aggregator token from AGGREGATOR_TOKENS")


def aggregator_id(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    settings: SettingsDep,
) -> str:
    """The aggregator the bearer token belongs to. Anything else is a 401.

    The token is compared with every configured token, in constant time, so how long a refusal
    takes says nothing about how close a guess was or which aggregator it nearly matched."""
    owner: str | None = None
    if credentials is not None:
        given = credentials.credentials.encode()
        for token, aggregator in settings.aggregator_tokens.items():
            if hmac.compare_digest(given, token.encode()):
                owner = aggregator
    if owner is not None:
        return owner
    _log_call(None, None, None, "unauthorized")
    raise HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        detail="Missing or invalid bearer token",
        headers={"WWW-Authenticate": "Bearer"},
    )


AggregatorDep = Annotated[str, Depends(aggregator_id)]

router = APIRouter(
    prefix="/api/aggregator", tags=["aggregator"], dependencies=[Depends(aggregator_id)]
)


# ---------------------------------------------------------------- responses


class CaseSummary(CamelModel):
    id: str
    status: AggregatorCaseStatus
    title: Localized
    customer_count: int
    sent_at: int
    sla_due_at: int
    stopped_at: int | None = None
    reminders_sent: int


class MaskedCustomer(CamelModel):
    case_id: str
    name: Localized
    phone: str
    language: Locale
    order_id: str


class CaseDetail(CaseSummary):
    description: Localized
    customers: list[MaskedCustomer]
    thread: list[ThreadMessage]


class Approval(CamelModel):
    by: str
    at: int


class Tally(CamelModel):
    ok: int
    total: int


class PackPeers(CamelModel):
    """The owner's own orders against every other aggregator's as one total."""

    label: Localized
    own: Tally
    others: Tally


class EvidencePack(CamelModel):
    aggregator_case_id: str
    verdict: Verdict
    # A Soob reviewer changed the AI's verdict before approving it.
    edited_by: str | None = None
    approval: Approval | None = None
    customer_count: int
    # Without `peers`: an aggregator never sees another's numbers.
    evidence: Evidence
    peers: PackPeers | None = None


# ---------------------------------------------------------------- requests


class StatusUpdate(CamelModel):
    status: Literal["acknowledged", "fixing"]


class FixRequest(CamelModel):
    note: Note


class ReturnRequest(CamelModel):
    reason: NonBlankText


# ---------------------------------------------------------------- reads


def _verdict(d: DemoData, ac: AggregatorCase) -> Verdict:
    source = d.cases.get(ac.source_case_id)
    return source.verdict if source else content().scenarios[ac.scenario_id].verdict


def _summary(d: DemoData, ac: AggregatorCase) -> CaseSummary:
    return CaseSummary(
        id=ac.id,
        status=ac.status,
        title=_verdict(d, ac).title,
        customer_count=ac.customer_count,
        sent_at=ac.sent_at,
        sla_due_at=ac.sla_due_at,
        stopped_at=ac.stopped_at,
        reminders_sent=ac.reminders_sent,
    )


def _detail(d: DemoData, ac: AggregatorCase) -> CaseDetail:
    ids = d.incidents[ac.incident_id].case_ids if ac.incident_id else [ac.source_case_id]
    cases = [d.cases[i] for i in ids if i in d.cases and d.cases[i].aggregator_case_id == ac.id]
    customers = []
    for c in cases:
        person = d.customers[c.customer_id]
        customers.append(
            MaskedCustomer(
                case_id=c.id,
                name=Localized(en=mask_name(person.name.en), ar=mask_name(person.name.ar)),
                phone=mask_phone(person.phone),
                language=person.language,
                order_id=c.order_id,
            )
        )
    return CaseDetail(
        **_summary(d, ac).model_dump(),
        description=_verdict(d, ac).description,
        customers=customers,
        thread=ac.thread,
    )


def _pack_peers(peers: PeerComparison | None, aggregator_id: str) -> PackPeers | None:
    """A port of `packPeers` in features/aggregator/select.ts."""
    own = next((r for r in peers.rows if r.aggregator_id == aggregator_id), None) if peers else None
    if peers is None or own is None:
        return None
    others = [r for r in peers.rows if r is not own]
    return PackPeers(
        label=peers.label,
        own=Tally(ok=own.ok, total=own.total),
        others=Tally(ok=sum(r.ok for r in others), total=sum(r.total for r in others)),
    )


def _evidence_pack(d: DemoData, ac: AggregatorCase) -> EvidencePack:
    """A port of `evidencePack` in features/aggregator/select.ts: the diagnosis and machine
    evidence, with only the logs that concern this aggregator, and no customer details."""
    source = d.cases.get(ac.source_case_id)
    evidence = content().scenarios[ac.scenario_id].evidence
    approved = next((a for a in source.actions if a.kind == "approved"), None) if source else None
    theirs = {s.service for s in evidence.trace if s.side == "aggregator"}
    logs = [log for log in evidence.logs if log.service in theirs or log.level != "info"]
    return EvidencePack(
        aggregator_case_id=ac.id,
        verdict=_verdict(d, ac),
        edited_by=source.verdict_edited_by if source else None,
        approval=Approval(by=approved.by, at=approved.at) if approved else None,
        customer_count=ac.customer_count,
        evidence=evidence.model_copy(update={"logs": logs, "peers": None}),
        peers=_pack_peers(evidence.peers, ac.aggregator_id),
    )


def _own_case(d: DemoData, owner: str, aggregator_case_id: str) -> AggregatorCase:
    """The case, if it is this aggregator's. Someone else's is a 404, the same as a missing one."""
    ac = d.aggregator_cases.get(aggregator_case_id)
    if ac is None or ac.aggregator_id != owner:
        raise HTTPException(
            status.HTTP_404_NOT_FOUND, detail=f"Unknown aggregator case {aggregator_case_id}"
        )
    return ac


# An agent that polls (every few seconds, say) would otherwise grow the log and push a snapshot to
# every stream on each call. A read that repeats one logged this recently changes nothing.
REPEAT_READ_MS = 30_000


def _log(d: DemoData, tool: McpTool, ac_id: str | None, en: str, ar: str, now: int) -> DemoData:
    return engine.record_mcp_call(d, tool, ac_id, Localized(en=en, ar=ar), now)


def _log_read(
    d: DemoData, tool: McpTool, ac_id: str | None, en: str, ar: str, now: int
) -> DemoData:
    """`_log`, unless the log already shows this read in the last REPEAT_READ_MS.

    "This read" is the same tool, case and summary, so a list whose answer has changed is logged
    again. The log is the state's own, so a reset forgets every earlier read."""
    for entry in reversed(d.mcp_log):
        if entry.at <= now - REPEAT_READ_MS:
            break
        if (entry.direction, entry.tool, entry.aggregator_case_id, entry.summary.en) == (
            "in",
            tool,
            ac_id,
            en,
        ):
            return d
    return _log(d, tool, ac_id, en, ar, now)


def _caller(owner: str) -> str:
    """Who the aggregator's calls are recorded as: its agent if it has one, else its ops team."""
    person = content().people.get(f"{owner}-agent")
    return person.id if person and person.kind == "agent" else f"{owner}-ops"


_STATUS_SUMMARY = {
    "acknowledged": ("Status set to acknowledged", "تحديث الحالة إلى مستلمة"),
    "fixing": ("Status set to fixing", "تحديث الحالة إلى قيد الإصلاح"),
}


# ---------------------------------------------------------------- the server log

_OUTCOMES = {
    status.HTTP_404_NOT_FOUND: "not_found",
    status.HTTP_409_CONFLICT: "conflict",
}


# `return_case` is an API call but not an MCP tool yet, so it has no line in the MCP activity log.
Call = McpTool | Literal["return_case"]


def _log_call(owner: str | None, tool: Call | None, case_id: str | None, outcome: str) -> None:
    logger.info(
        "aggregator call",
        extra=fields(aggregator=owner, tool=tool, case_id=case_id, outcome=outcome),
    )


@contextmanager
def _logged(owner: str, tool: Call, case_id: str | None = None) -> Generator[None]:
    """Logs the call's outcome: ok, not_found, conflict, or error."""
    try:
        yield
    except HTTPException as e:
        _log_call(owner, tool, case_id, _OUTCOMES.get(e.status_code, str(e.status_code)))
        raise
    except Exception:
        _log_call(owner, tool, case_id, "error")
        raise
    _log_call(owner, tool, case_id, "ok")


# ---------------------------------------------------------------- routes


@router.get("/cases", response_model_exclude_none=True)
def list_open_cases(store: StoreDep, owner: AggregatorDep) -> list[CaseSummary]:
    """`list_open_cases`: open cases (least time left first), then fixed ones (newest first)."""

    def step(d: DemoData, now: int) -> tuple[DemoData, list[CaseSummary]]:
        mine = [ac for ac in d.aggregator_cases.values() if ac.aggregator_id == owner]
        closed = engine.aggregator_case_closed
        open_ = sorted((ac for ac in mine if not closed(ac)), key=lambda ac: ac.sla_due_at)
        fixed = sorted((ac for ac in mine if closed(ac)), key=lambda ac: -ac.sent_at)
        listed = [*open_, *fixed]
        new = sum(1 for ac in mine if ac.status == "new")
        first = listed[0].id if listed else None
        en, ar = f"Listed open cases ({new} new)", f"عرض الحالات المفتوحة ({new} جديدة)"
        logged = _log_read(d, "list_open_cases", first, en, ar, now)
        return logged, [_summary(d, ac) for ac in listed]

    with _logged(owner, "list_open_cases"):
        return store.update(step)


@router.get("/cases/{case_id}", response_model_exclude_none=True)
def get_case(case_id: str, store: StoreDep, owner: AggregatorDep) -> CaseDetail:
    """`get_case`: the case, its thread, and its customers with names and phones masked."""

    def step(d: DemoData, now: int) -> tuple[DemoData, CaseDetail]:
        ac = _own_case(d, owner, case_id)
        en, ar = f"Read case {ac.id}", f"قراءة الحالة {ac.id}"
        logged = _log_read(d, "get_case", ac.id, en, ar, now)
        return logged, _detail(d, ac)

    with _logged(owner, "get_case", case_id):
        return store.update(step)


@router.get("/cases/{case_id}/evidence", response_model_exclude_none=True)
def get_evidence(case_id: str, store: StoreDep, owner: AggregatorDep) -> EvidencePack:
    """`get_evidence`: the verdict, its approval, the trace, this side's logs and the metric."""

    def step(d: DemoData, now: int) -> tuple[DemoData, EvidencePack]:
        ac = _own_case(d, owner, case_id)
        en, ar = "Pulled the evidence pack", "سحب حزمة الأدلة"
        return _log_read(d, "get_evidence", ac.id, en, ar, now), _evidence_pack(d, ac)

    with _logged(owner, "get_evidence", case_id):
        return store.update(step)


@router.post("/cases/{case_id}/status", response_model_exclude_none=True)
def update_status(
    case_id: str, body: StatusUpdate, store: StoreDep, owner: AggregatorDep
) -> CaseDetail:
    """`update_status`: acknowledged, then fixing. A case never moves back (409)."""

    def step(d: DemoData, now: int) -> tuple[DemoData, CaseDetail]:
        ac = _own_case(d, owner, case_id)
        moved = engine.update_status(d, ac.id, body.status, by=_caller(owner), now=now)
        if moved is d:
            raise _conflict(ac)
        en, ar = _STATUS_SUMMARY[body.status]
        logged = _log(moved, "update_status", ac.id, en, ar, now)
        return logged, _detail(logged, logged.aggregator_cases[ac.id])

    with _logged(owner, "update_status", case_id):
        return store.update(step)


@router.post("/cases/{case_id}/fix", response_model_exclude_none=True)
def post_fix(case_id: str, body: FixRequest, store: StoreDep, owner: AggregatorDep) -> CaseDetail:
    """`post_fix`: closes the case, stops its SLA clock and tells every customer it covers."""

    def step(d: DemoData, now: int) -> tuple[DemoData, CaseDetail]:
        ac = _own_case(d, owner, case_id)
        by = _caller(owner)
        fixed = engine.post_fix(d, ac.id, by=by, note=body.note, now=now)
        if fixed is d:
            raise _conflict(ac)
        # The engine already logs a fix its agent posts.
        person = content().people.get(by)
        if person is None or person.kind != "agent":
            en, ar = f"Fix posted on {ac.id}", f"نُشر الإصلاح على {ac.id}"
            fixed = _log(fixed, "post_fix", ac.id, en, ar, now)
        return fixed, _detail(fixed, fixed.aggregator_cases[ac.id])

    with _logged(owner, "post_fix", case_id):
        return store.update(step)


@router.post("/cases/{case_id}/return", response_model_exclude_none=True)
def return_case(
    case_id: str, body: ReturnRequest, store: StoreDep, owner: AggregatorDep
) -> CaseDetail:
    """The fault isn't this aggregator's: the case goes back to Soob's reviewer with the reason,
    and its SLA clock stops. No customer is told."""

    def step(d: DemoData, now: int) -> tuple[DemoData, CaseDetail]:
        ac = _own_case(d, owner, case_id)
        returned = engine.return_case(d, ac.id, by=_caller(owner), reason=body.reason, now=now)
        if returned is d:
            raise _conflict(ac)
        return returned, _detail(returned, returned.aggregator_cases[ac.id])

    with _logged(owner, "return_case", case_id):
        return store.update(step)


def _conflict(ac: AggregatorCase) -> HTTPException:
    if ac.status == "returned":
        return HTTPException(status.HTTP_409_CONFLICT, detail=f"Case {ac.id} was returned to Soob")
    if ac.status == "fixed":
        return HTTPException(status.HTTP_409_CONFLICT, detail=f"Case {ac.id} is already fixed")
    return HTTPException(
        status.HTTP_409_CONFLICT, detail=f"Case {ac.id} is {ac.status}; it can only move forward"
    )
