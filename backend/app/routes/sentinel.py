"""Sentinel's API (docs/sentinel/DESIGN.md §3): state, stream, metrics, incidents, pre-cases,
playbooks, ingest, the approval, the kill switch and the demo controls.

Plain `def` routes (FastAPI's threadpool) except the `async` stream, as in routes/demo.py.
Errors are `{"detail"}`, plus `"code"` where the client must react: `needs_approval`,
`kill_switch`, `already_injected`. 404 unknown id; 409 a decision the state has moved past;
422 validation (including an approver who isn't Soob staff).
"""

from collections.abc import AsyncIterable
from typing import Annotated

import anyio
from fastapi import APIRouter, Body, HTTPException, Query, status
from fastapi.responses import JSONResponse
from fastapi.sse import EventSourceResponse, ServerSentEvent

from app.sentinel.engine import AlreadyInjected, UnknownId
from app.sentinel.models import (
    ApproveRequest,
    Incident,
    IncidentDetail,
    IncidentList,
    IngestRequest,
    IngestResponse,
    InjectRequest,
    InjectResponse,
    KillSwitchRequest,
    MetricsResponse,
    Playbook,
    PlaybookList,
    PreCase,
    PreCaseList,
    PreCaseStatus,
    RejectRequest,
    RuleId,
    SentinelSnapshot,
)
from app.sentinel.playbooks import KillSwitchOn, NeedsApproval, NotActionable, NotAwaitingApproval
from app.sentinel.runtime import SentinelDep
from app.settings import SettingsDep

router = APIRouter(prefix="/api/sentinel", tags=["sentinel"])

# How long EventSource waits before reconnecting once a stream ends (as /api/stream).
RECONNECT_MS = 2000


def _conflict(e: Exception, code: str | None = None) -> JSONResponse:
    body = {"detail": str(e)} | ({"code": code} if code else {})
    return JSONResponse(body, status_code=status.HTTP_409_CONFLICT)


def _not_found(e: Exception) -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, detail=str(e).strip("'\""))


# Read -----------------------------------------------------------------------------------------


@router.get("/state", response_model_exclude_none=True)
def get_state(runtime: SentinelDep) -> SentinelSnapshot:
    return runtime.state()


@router.get("/stream", response_class=EventSourceResponse)
async def stream(runtime: SentinelDep, settings: SettingsDep) -> AsyncIterable[ServerSentEvent]:
    """A `snapshot` now and after every change, then that change's discrete notices; each event's
    `id` is the revision and the first sets the reconnect delay. Ends on shutdown or after
    STREAM_MAX_SECONDS, like /api/stream."""
    await anyio.to_thread.run_sync(runtime.prepare)  # build the world off the event loop
    retry: int | None = RECONNECT_MS
    deadline = anyio.current_time() + settings.stream_max_seconds
    async with runtime.subscribe() as sub:
        while True:
            frames = None
            # No yield inside the cancel scope: it must not span the consumer's code.
            with anyio.move_on_after(deadline - anyio.current_time()):
                frames = await sub.next()
            if frames is None:
                return
            for frame in frames:
                yield ServerSentEvent(
                    event=frame.event, id=str(frame.revision), retry=retry, raw_data=frame.data
                )
                retry = None


@router.get("/metrics", response_model_exclude_none=True)
def get_metrics(runtime: SentinelDep) -> MetricsResponse:
    return runtime.metrics()


@router.get("/incidents", response_model_exclude_none=True)
def list_incidents(runtime: SentinelDep) -> IncidentList:
    return IncidentList(items=runtime.incidents())


@router.get("/incidents/{incident_id}", response_model_exclude_none=True)
def get_incident(incident_id: str, runtime: SentinelDep) -> IncidentDetail:
    try:
        return runtime.incident(incident_id)
    except UnknownId as e:
        raise _not_found(e) from None


@router.get("/precases", response_model_exclude_none=True)
def list_precases(
    runtime: SentinelDep,
    status_: Annotated[PreCaseStatus | None, Query(alias="status")] = None,
    incident_id: Annotated[str | None, Query(alias="incidentId")] = None,
    rule_id: Annotated[RuleId | None, Query(alias="ruleId")] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> PreCaseList:
    items, total = runtime.precases(
        status=status_, incident_id=incident_id, rule_id=rule_id, limit=limit, offset=offset
    )
    return PreCaseList(items=items, total=total)


@router.get("/precases/{precase_id}", response_model_exclude_none=True)
def get_precase(precase_id: str, runtime: SentinelDep) -> PreCase:
    try:
        return runtime.precase(precase_id)
    except UnknownId as e:
        raise _not_found(e) from None


@router.get("/playbooks", response_model_exclude_none=True)
def list_playbooks(runtime: SentinelDep) -> PlaybookList:
    return PlaybookList(items=runtime.playbooks())


# Ingest ---------------------------------------------------------------------------------------


@router.post("/events", status_code=status.HTTP_202_ACCEPTED, response_model_exclude_none=True)
def ingest(body: Annotated[IngestRequest, Body()], runtime: SentinelDep) -> IngestResponse:
    """1..200 events; a repeated eventId is counted, not applied. Personal data is refused (422)."""
    result = runtime.ingest(body.events)
    return IngestResponse(accepted=result.accepted, duplicates=result.duplicates)


# Pre-case actions -----------------------------------------------------------------------------


@router.post(
    "/precases/{precase_id}/remediate",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=PreCase,
    response_model_exclude_none=True,
)
def remediate_precase(
    precase_id: str, body: Annotated[ApproveRequest, Body()], runtime: SentinelDep
) -> PreCase | JSONResponse:
    try:
        return runtime.remediate(precase_id, body.approved_by)
    except UnknownId as e:
        raise _not_found(e) from None
    except NeedsApproval as e:
        return _conflict(e, "needs_approval")
    except KillSwitchOn as e:
        return _conflict(e, "kill_switch")
    except NotActionable as e:
        return _conflict(e)


@router.post(
    "/precases/{precase_id}/verify", response_model=PreCase, response_model_exclude_none=True
)
def verify_precase(precase_id: str, runtime: SentinelDep) -> PreCase | JSONResponse:
    try:
        return runtime.verify(precase_id)
    except UnknownId as e:
        raise _not_found(e) from None
    except NotActionable as e:
        return _conflict(e)


@router.post(
    "/precases/{precase_id}/reject", response_model=PreCase, response_model_exclude_none=True
)
def reject_precase(
    precase_id: str, body: Annotated[RejectRequest, Body()], runtime: SentinelDep
) -> PreCase | JSONResponse:
    try:
        return runtime.reject(precase_id)
    except UnknownId as e:
        raise _not_found(e) from None
    except NotActionable as e:
        return _conflict(e)


# The approval and the kill switch -------------------------------------------------------------


@router.post(
    "/incidents/{incident_id}/playbook",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=Incident,
    response_model_exclude_none=True,
)
def approve_incident(
    incident_id: str, body: Annotated[ApproveRequest, Body()], runtime: SentinelDep
) -> Incident | JSONResponse:
    """The human approval: runs the plan for every pre-case still waiting, 100 per tick.
    409 `kill_switch` if one of its playbooks is stopped; 409 without a code means it was
    already approved, runs on its own, or is done (the client treats that as done)."""
    try:
        return runtime.approve(incident_id, body.approved_by)
    except UnknownId as e:
        raise _not_found(e) from None
    except KillSwitchOn as e:
        return _conflict(e, "kill_switch")
    except NotAwaitingApproval as e:
        return _conflict(e)


@router.post("/playbooks/{playbook_id}/kill-switch", response_model_exclude_none=True)
def kill_switch(
    playbook_id: str, body: Annotated[KillSwitchRequest, Body()], runtime: SentinelDep
) -> Playbook:
    """`enabled: false` stops the playbook at once; `true` lets it run again."""
    try:
        return runtime.set_playbook(playbook_id, body.enabled)
    except UnknownId as e:
        raise _not_found(e) from None


# Demo controls --------------------------------------------------------------------------------


@router.post(
    "/demo/inject",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=InjectResponse,
    response_model_exclude_none=True,
)
def inject(
    body: Annotated[InjectRequest, Body()], runtime: SentinelDep
) -> InjectResponse | JSONResponse:
    """Ingests one planted defect, back-dated from now; detection happens on the next tick."""
    try:
        return runtime.inject(body.defect)
    except AlreadyInjected:
        return _conflict(
            Exception(f"{body.defect} was already injected since the last reset"),
            "already_injected",
        )


@router.post("/demo/reset", response_model_exclude_none=True)
def reset(runtime: SentinelDep) -> SentinelSnapshot:
    return runtime.reset()
