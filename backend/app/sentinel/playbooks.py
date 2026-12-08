"""Playbooks and the remediation executor (docs/sentinel/DESIGN.md §4.3, §6, §6.1).

The registry PB-01..PB-09 says what each playbook does, how risky it is, whose systems it changes
and which event verifies it. `auto` is derived: only a low-risk playbook on Soob's own systems.

`Remediator` owns every plan (one per published incident, or per standalone pre-case), the kill
switches and the actions in flight. Policy, each rule tested in test_playbooks.py:

1. Auto only when every playbook in the plan is low risk and runs at Soob, the blast radius is at
   most 200, every playbook is enabled, and `AUTO_DELAY_MS` has passed. Anything else needs a Soob
   person's approval (`blast_radius`, `risk_tier`, `partner_system`, in that order).
2. An approval runs the plan for every pre-case that has no action yet, `ACTIONS_PER_TICK` per tick.
3. Two attempts per pre-case at most: attempt 1 and one retry. Actions are idempotent on
   `(precase_id, playbook_id, attempt)`.
4. An action moves the pre-case to `verifying`; only its verify event, seen after the action,
   resolves it. No verify within `VERIFY_TIMEOUT_MS`: retry once, then escalate (`verify_failed`).
   A side action (the PB-08 credit) runs once beside the main one and never decides the outcome.
5. A kill switch takes effect at once: queued actions of that playbook are dropped, their pre-cases
   escalate (`kill_switch`) and the plan is `blocked_kill_switch`. Actions already sent still
   verify. Turning it back on resumes nothing.
"""

from collections import Counter
from collections.abc import Callable, Iterable, Sequence
from dataclasses import dataclass, field
from typing import Literal

from app.domain.types import Localized
from app.sentinel.models import (
    SENTINEL_ACTOR,
    ActionExecutedNotice,
    ActionRecord,
    Approval,
    ApprovalReason,
    CaseEscalatedNotice,
    CaseVerifiedNotice,
    EscalationReason,
    EventType,
    Notice,
    Playbook,
    PlaybookId,
    PreCase,
    Remediation,
    RemediationState,
    SentinelEvent,
)

AUTO_DELAY_MS = 1_500
ACTIONS_PER_TICK = 100
VERIFY_TIMEOUT_MS = 3_000
BLAST_RADIUS_CAP = 200
MAX_ATTEMPTS = 2
CREDIT_SAR = 20

Attempt = Literal[1, 2]
NotifyKind = Literal["fixed", "fixing"]
# Not yet acted on: detected, or queued for a batch.
QUEUED = frozenset({"open", "remediating"})


@dataclass(frozen=True, slots=True)
class PlaybookSpec:
    id: PlaybookId
    action: Localized
    verify: Localized
    risk: Literal["low", "medium"]
    runs_at: Literal["soob", "aggregator"]
    verify_event: EventType

    @property
    def auto(self) -> bool:
        """Derived, never configured: low risk and on Soob's own systems."""
        return self.risk == "low" and self.runs_at == "soob"


def _pb(
    pid: PlaybookId,
    action: tuple[str, str],
    verify: tuple[str, str],
    risk: Literal["low", "medium"],
    runs_at: Literal["soob", "aggregator"],
    verify_event: EventType,
) -> PlaybookSpec:
    return PlaybookSpec(
        pid,
        Localized(en=action[0], ar=action[1]),
        Localized(en=verify[0], ar=verify[1]),
        risk,
        runs_at,
        verify_event,
    )


PLAYBOOKS: dict[PlaybookId, PlaybookSpec] = {
    "PB-01": _pb(
        "PB-01",
        ("Re-trigger order creation", "إعادة إنشاء الطلب"),
        ("An order exists", "الطلب موجود"),
        "low",
        "soob",
        "order.created",
    ),
    "PB-02": _pb(
        "PB-02",
        ("Re-apply the bundle", "إعادة تطبيق الباقة"),
        ("A data session starts", "تبدأ جلسة بيانات"),
        "low",
        "soob",
        "session.started",
    ),
    "PB-03": _pb(
        "PB-03",
        (
            "Re-send the eSIM profile on the last good template",
            "إعادة إرسال ملف الشريحة الإلكترونية على آخر قالب سليم",
        ),
        ("The eSIM download completes", "يكتمل تنزيل الشريحة الإلكترونية"),
        "low",
        "aggregator",
        "esim.download_completed",
    ),
    "PB-04": _pb(
        "PB-04",
        ("Push APN and carrier settings", "إرسال إعدادات الشبكة ونقطة الاتصال"),
        ("A data session starts", "تبدأ جلسة بيانات"),
        "low",
        "aggregator",
        "session.started",
    ),
    "PB-05": _pb(
        "PB-05",
        ("Enable the line or profile", "تفعيل الخط أو الملف"),
        ("The line is enabled", "الخط مفعّل"),
        "low",
        "aggregator",
        "line.enabled",
    ),
    "PB-06": _pb(
        "PB-06",
        ("Retry the Nafath callback", "إعادة محاولة استدعاء نفاذ"),
        ("Nafath confirms the identity", "نفاذ يؤكد الهوية"),
        "low",
        "soob",
        "identity.callback",
    ),
    "PB-07": _pb(
        "PB-07",
        ("Resubmit the port request", "إعادة تقديم طلب نقل الرقم"),
        ("The port status advances", "حالة نقل الرقم تتقدم"),
        "medium",
        "aggregator",
        "port.submitted",
    ),
    "PB-08": _pb(
        "PB-08",
        ("Issue a SAR 20 credit", "إضافة رصيد 20 ريال"),
        ("The credit is in the ledger", "الرصيد مسجّل في الدفتر"),
        "medium",
        "soob",
        "credit.issued",
    ),
    "PB-09": _pb(
        "PB-09",
        ("Notify the customer only", "تنبيه العميل فقط"),
        ("The message is sent", "الرسالة انرسلت"),
        "low",
        "soob",
        "notify.sent",
    ),
}
# Run once beside the plan's main playbook; they never resolve or escalate a pre-case.
SIDE_PLAYBOOKS: frozenset[PlaybookId] = frozenset({"PB-08", "PB-09"})


def approval_reasons(playbook_ids: Sequence[PlaybookId], blast_radius: int) -> list[ApprovalReason]:
    """Why a plan can't run on its own, in the contract's order. Empty: it may auto-run."""
    specs = [PLAYBOOKS[p] for p in playbook_ids]
    reasons: list[ApprovalReason] = []
    if blast_radius > BLAST_RADIUS_CAP:
        reasons.append("blast_radius")
    if any(s.risk == "medium" for s in specs):
        reasons.append("risk_tier")
    if any(s.runs_at == "aggregator" for s in specs):
        reasons.append("partner_system")
    return reasons


def action_key(precase_id: str, playbook_id: PlaybookId, attempt: int) -> str:
    return f"{precase_id}:{playbook_id}:{attempt}"


class KillSwitchOn(Exception):
    """A playbook of the plan is stopped by its kill switch."""


class NotAwaitingApproval(Exception):
    """The plan was already approved, runs on its own, or is done."""


class NeedsApproval(Exception):
    """The pre-case belongs to an incident that needs an approval: approve the incident."""


class NotActionable(Exception):
    """The pre-case's status doesn't allow this (the state has moved past it)."""


@dataclass(slots=True)
class Plan:
    """One remediation plan: for a published incident, or a standalone pre-case."""

    playbook_ids: tuple[PlaybookId, ...]
    precase_ids: list[str]  # the incident's own list: pre-cases joining later are covered too
    decided_at: int
    reasons: list[ApprovalReason]
    incident_id: str | None = None
    approval: Approval | None = None
    started_at: int | None = None
    finished_at: int | None = None
    blocked: bool = False
    retried: set[str] = field(default_factory=set)

    @property
    def needs_approval(self) -> bool:
        return bool(self.reasons)

    @property
    def primary(self) -> PlaybookId:
        return next(p for p in self.playbook_ids if p not in SIDE_PLAYBOOKS)

    def may_run(self, now: int) -> bool:
        if self.blocked:
            return False
        if self.approval is not None:
            return True
        return not self.needs_approval and now >= self.decided_at + AUTO_DELAY_MS


@dataclass(slots=True)
class Pending:
    """An executed action waiting for its verify event."""

    precase_id: str
    subscriber_id: str
    playbook_id: PlaybookId
    attempt: Attempt
    at: int
    by: str
    order_id: str | None
    passed_at: int | None = None


def remediation_state(plan: Plan | None, pending: int, verifying: int) -> RemediationState:
    """§6.1, checked top-down."""
    if plan is None:
        return "idle"
    if plan.blocked:
        return "blocked_kill_switch"
    if plan.started_at is None:
        return "awaiting_approval" if plan.needs_approval else "auto_pending"
    return "running" if pending + verifying > 0 else "done"


Outcomes = Callable[[PlaybookId, PreCase, int, int], list[SentinelEvent]]
Schedule = Callable[[Iterable[SentinelEvent]], None]
Close = Callable[[PreCase, NotifyKind, int], None]
OrderOf = Callable[[str], str | None]


class Remediator:
    """Plans, runs and verifies playbook actions over the engine's pre-cases."""

    def __init__(
        self,
        precases: dict[str, PreCase],
        outcomes: Outcomes,
        schedule: Schedule,
        close: Close,
        order_of: OrderOf = lambda _: None,
    ) -> None:
        self.precases = precases
        self._outcomes = outcomes
        self._schedule = schedule
        self._close = close
        self._order_of = order_of
        self.enabled: dict[PlaybookId, bool] = dict.fromkeys(PLAYBOOKS, True)
        self.runs: Counter[PlaybookId] = Counter()
        self.plans: dict[str, Plan] = {}  # by incident id, or by pre-case id when standalone
        self.pending: dict[tuple[str, PlaybookId], Pending] = {}
        self._watch: dict[tuple[str, str], list[tuple[str, PlaybookId]]] = {}
        self._keys: set[str] = set()
        self._unplanned: dict[str, tuple[PlaybookId, ...]] = {}
        self._manual: dict[str, str] = {}  # pre-case id -> the person who asked

    # Plans ------------------------------------------------------------------------------------

    def plan_for(self, pc: PreCase) -> Plan | None:
        if pc.incident_id is not None and pc.incident_id in self.plans:
            return self.plans[pc.incident_id]
        return self.plans.get(pc.id)

    def track(self, pc: PreCase, playbook_ids: tuple[PlaybookId, ...]) -> None:
        """A new pre-case: planned with its incident, or alone after the auto delay."""
        self._unplanned[pc.id] = playbook_ids

    def plan_incident(
        self,
        incident_id: str,
        playbook_ids: tuple[PlaybookId, ...],
        precase_ids: list[str],
        blast_radius: int,
        now: int,
        notices: list[Notice],
    ) -> Plan:
        plan = Plan(
            playbook_ids,
            precase_ids,
            now,
            approval_reasons(playbook_ids, blast_radius),
            incident_id=incident_id,
        )
        self.plans[incident_id] = plan
        if not all(self.enabled[p] for p in playbook_ids):
            self._block(plan, now, notices)
        return plan

    def _plan_standalone(self, now: int, notices: list[Notice]) -> bool:
        changed = False
        for pid, playbook_ids in list(self._unplanned.items()):
            pc = self.precases[pid]
            if pc.incident_id is not None or pc.status != "open":
                del self._unplanned[pid]
                continue
            if now < pc.detected_at + AUTO_DELAY_MS:
                continue
            del self._unplanned[pid]
            plan = Plan(playbook_ids, [pid], now, approval_reasons(playbook_ids, 1))
            self.plans[pid] = plan
            if not all(self.enabled[p] for p in playbook_ids):
                self._block(plan, now, notices)
            elif plan.needs_approval:
                self._escalate(pc, "needs_human", now)
                notices.append(CaseEscalatedNotice(count=1, reason="needs_human", at=now))
            changed = True
        return changed

    # The remediation step ---------------------------------------------------------------------

    def step(self, now: int, notices: list[Notice]) -> bool:
        """Plan standalone pre-cases, then run manual and planned actions (one batch per plan)."""
        changed = self._plan_standalone(now, notices)
        executed: Counter[tuple[str | None, PlaybookId, int, str]] = Counter()
        for pid, by in list(self._manual.items())[:ACTIONS_PER_TICK]:
            del self._manual[pid]
            pc = self.precases[pid]
            plan = self.plan_for(pc)
            playbook_ids = plan.playbook_ids if plan else self._unplanned.get(pid, ())
            if not playbook_ids or not all(self.enabled[p] for p in playbook_ids):
                continue
            attempt = self._next_attempt(pc, playbook_ids)
            if attempt is None:
                continue
            todo = playbook_ids if attempt == 1 else (_primary(playbook_ids),)
            self._act(pc, todo, attempt, by, now, executed)
        for plan in self.plans.values():
            if not plan.may_run(now):
                continue
            if plan.started_at is None:
                plan.started_at = now
            by = plan.approval.by if plan.approval is not None else SENTINEL_ACTOR
            queue = [
                pc
                for pid in plan.precase_ids
                if (pc := self.precases[pid]).status in QUEUED
                and not pc.actions
                and pid not in self._manual
            ]
            for pc in queue[:ACTIONS_PER_TICK]:
                self._act(pc, plan.playbook_ids, 1, by, now, executed)
            for pc in queue[ACTIONS_PER_TICK:]:
                pc.status = "remediating"
        for (incident_id, pb, attempt, by), count in executed.items():
            notices.append(
                ActionExecutedNotice(
                    incident_id=incident_id,
                    playbook_id=pb,
                    attempt=1 if attempt == 1 else 2,
                    count=count,
                    by=by,
                    at=now,
                )
            )
        return changed or bool(executed)

    def _next_attempt(self, pc: PreCase, playbook_ids: tuple[PlaybookId, ...]) -> Attempt | None:
        primary = _primary(playbook_ids)
        done = [a.attempt for a in pc.actions if a.playbook_id == primary]
        if not done:
            return 1
        return 2 if max(done) < MAX_ATTEMPTS else None

    def _act(
        self,
        pc: PreCase,
        playbook_ids: Iterable[PlaybookId],
        attempt: Attempt,
        by: str,
        now: int,
        executed: Counter[tuple[str | None, PlaybookId, int, str]],
    ) -> None:
        acted = False
        for pb in playbook_ids:
            key = action_key(pc.id, pb, attempt)
            if key in self._keys:
                continue  # idempotent: the same key never runs twice
            self._keys.add(key)
            pc.actions.append(
                ActionRecord(playbook_id=pb, attempt=attempt, key=key, at=now, by=by, result="ok")
            )
            self.runs[pb] += 1
            self.pending[(pc.id, pb)] = Pending(
                pc.id, pc.subscriber_id, pb, attempt, now, by, self._order_of(pc.id)
            )
            watch = self._watch.setdefault((pc.subscriber_id, PLAYBOOKS[pb].verify_event), [])
            if (pc.id, pb) not in watch:
                watch.append((pc.id, pb))
            self._schedule(self._outcomes(pb, pc, now, attempt))
            executed[(pc.incident_id, pb, attempt, by)] += 1
            acted = True
        if acted:
            pc.status = "verifying"
            pc.escalation_reason = None

    # Verification -----------------------------------------------------------------------------

    def observe(self, event: SentinelEvent) -> bool:
        """An ingested event; True when it passes a waiting verify (a "fix" in the ticker)."""
        if event.subscriber_id is None:
            return False
        waiting = self._watch.get((event.subscriber_id, event.type))
        if not waiting:
            return False
        hit = False
        for pid, pb in waiting:
            p = self.pending.get((pid, pb))
            if p is None or p.passed_at is not None or event.ts <= p.at:
                continue
            if p.order_id is not None and event.order_id not in (None, p.order_id):
                continue
            p.passed_at = event.ts
            hit = True
        return hit

    def verify_step(self, now: int, notices: list[Notice]) -> bool:
        verified: Counter[str | None] = Counter()
        escalated: Counter[tuple[str | None, EscalationReason]] = Counter()
        executed: Counter[tuple[str | None, PlaybookId, int, str]] = Counter()
        for key in list(self.pending):
            self._check(key, now, verified, escalated, executed)
        for incident_id, count in verified.items():
            notices.append(CaseVerifiedNotice(incident_id=incident_id, count=count, at=now))
        for (incident_id, reason), count in escalated.items():
            notices.append(
                CaseEscalatedNotice(incident_id=incident_id, count=count, reason=reason, at=now)
            )
        for (incident_id, pb, attempt, by), count in executed.items():
            notices.append(
                ActionExecutedNotice(
                    incident_id=incident_id,
                    playbook_id=pb,
                    attempt=1 if attempt == 1 else 2,
                    count=count,
                    by=by,
                    at=now,
                )
            )
        return bool(verified or escalated or executed)

    def verify_now(self, pc: PreCase, now: int, notices: list[Notice]) -> None:
        """Check one verifying pre-case's actions now (POST /precases/{id}/verify)."""
        if pc.status != "verifying":
            raise NotActionable(f"{pc.id} is {pc.status}, not verifying")
        verified: Counter[str | None] = Counter()
        escalated: Counter[tuple[str | None, EscalationReason]] = Counter()
        executed: Counter[tuple[str | None, PlaybookId, int, str]] = Counter()
        for key in [k for k in self.pending if k[0] == pc.id]:
            self._check(key, now, verified, escalated, executed)

    def _check(
        self,
        key: tuple[str, PlaybookId],
        now: int,
        verified: Counter[str | None],
        escalated: Counter[tuple[str | None, EscalationReason]],
        executed: Counter[tuple[str | None, PlaybookId, int, str]],
    ) -> None:
        p = self.pending[key]
        pc = self.precases[p.precase_id]
        if pc.status == "false_positive":
            del self.pending[key]
            return
        plan = self.plan_for(pc)
        primary = plan.primary if plan is not None else _primary((p.playbook_id,))
        if p.passed_at is not None:
            del self.pending[key]
            self._mark_verified(pc, p)
            if p.playbook_id == primary and pc.status == "verifying":
                # A side action (the credit) verified by the same time counts in the message.
                for other in [o for k, o in self.pending.items() if k[0] == pc.id]:
                    if other.passed_at is not None:
                        self._mark_verified(pc, other)
                pc.status = "resolved"  # the only way in: a passed verify
                pc.escalation_reason = None
                self._close(pc, "fixed", now)
                verified[pc.incident_id] += 1
            return
        if now - p.at < VERIFY_TIMEOUT_MS:
            return
        del self.pending[key]
        if p.playbook_id != primary or pc.status != "verifying":
            return
        if p.attempt < MAX_ATTEMPTS and self.enabled[p.playbook_id]:
            if plan is not None:
                plan.retried.add(pc.id)
            self._act(pc, (p.playbook_id,), 2, p.by, now, executed)
            return
        reason: EscalationReason = "verify_failed" if p.attempt >= MAX_ATTEMPTS else "kill_switch"
        self._escalate(pc, reason, now)
        escalated[(pc.incident_id, reason)] += 1

    @staticmethod
    def _mark_verified(pc: PreCase, p: Pending) -> None:
        for i, action in enumerate(pc.actions):
            if action.key == action_key(pc.id, p.playbook_id, p.attempt):
                pc.actions[i] = action.model_copy(update={"verified_at": p.passed_at})

    def _escalate(self, pc: PreCase, reason: EscalationReason, now: int) -> None:
        pc.status = "escalated"
        pc.escalation_reason = reason
        self._close(pc, "fixing", now)

    # Commands ---------------------------------------------------------------------------------

    def _block(self, plan: Plan, now: int, notices: list[Notice]) -> None:
        """Kill switch: drop the plan's queued actions; their pre-cases go to a person."""
        plan.blocked = True
        dropped = 0
        for pid in plan.precase_ids:
            pc = self.precases[pid]
            if pc.status in QUEUED and not pc.actions:
                self._manual.pop(pid, None)
                self._escalate(pc, "kill_switch", now)
                dropped += 1
        if dropped:
            notices.append(
                CaseEscalatedNotice(
                    incident_id=plan.incident_id, count=dropped, reason="kill_switch", at=now
                )
            )

    def set_enabled(
        self, playbook_id: PlaybookId, enabled: bool, now: int, notices: list[Notice]
    ) -> bool:
        """Throw (enabled=False) or reset a kill switch. False when nothing changed."""
        if self.enabled[playbook_id] == enabled:
            return False
        self.enabled[playbook_id] = enabled
        if enabled:
            return True
        for plan in self.plans.values():
            if playbook_id not in plan.playbook_ids or plan.blocked:
                continue
            if plan.needs_approval and plan.approval is None:
                continue  # nothing queued yet; approving it answers kill_switch
            if any(
                (pc := self.precases[pid]).status in QUEUED and not pc.actions
                for pid in plan.precase_ids
            ):
                self._block(plan, now, notices)
        for pid in list(self._manual):
            pc = self.precases[pid]
            plan = self.plan_for(pc)
            if plan is not None and playbook_id in plan.playbook_ids:
                del self._manual[pid]
                self._escalate(pc, "kill_switch", now)
        return True

    def approve(self, incident_id: str, by: str, now: int) -> Plan:
        plan = self.plans.get(incident_id)
        if plan is None or plan.approval is not None or not plan.needs_approval:
            raise NotAwaitingApproval(f"{incident_id} is not waiting for an approval")
        stopped = [p for p in plan.playbook_ids if not self.enabled[p]]
        if stopped:
            raise KillSwitchOn(f"{', '.join(stopped)} is stopped by its kill switch")
        if plan.blocked:
            raise NotAwaitingApproval(f"{incident_id} was stopped by a kill switch")
        plan.approval = Approval(by=by, at=now)
        plan.started_at = now
        for pid in plan.precase_ids:
            pc = self.precases[pid]
            if pc.status == "open" and not pc.actions:
                pc.status = "remediating"
        return plan

    def remediate(
        self, pc: PreCase, playbook_ids: tuple[PlaybookId, ...], by: str, now: int
    ) -> None:
        """A person asks for one pre-case's fix; it runs in the next tick."""
        if pc.status not in ("open", "escalated"):
            raise NotActionable(f"{pc.id} is {pc.status}")
        plan = self.plan_for(pc)
        if (
            plan is not None
            and plan.incident_id is not None
            and plan.needs_approval
            and plan.approval is None
            and not plan.blocked
        ):
            raise NeedsApproval(f"{pc.id} belongs to {plan.incident_id}: approve the incident")
        plan_ids = plan.playbook_ids if plan is not None else playbook_ids
        stopped = [p for p in plan_ids if not self.enabled[p]]
        if stopped:
            raise KillSwitchOn(f"{', '.join(stopped)} is stopped by its kill switch")
        if self._next_attempt(pc, plan_ids) is None:
            raise NotActionable(f"{pc.id} has used both attempts")
        if plan is None:
            self._unplanned.pop(pc.id, None)
            self.plans[pc.id] = Plan(
                playbook_ids, [pc.id], now, [], approval=Approval(by=by, at=now), started_at=now
            )
        self._manual[pc.id] = by
        pc.status = "remediating"

    def reject(self, pc: PreCase) -> None:
        if pc.status in ("resolved", "false_positive"):
            raise NotActionable(f"{pc.id} is already {pc.status}")
        pc.status = "false_positive"
        pc.escalation_reason = None
        self._manual.pop(pc.id, None)
        self._unplanned.pop(pc.id, None)
        for key in [k for k in self.pending if k[0] == pc.id]:
            del self.pending[key]

    # Read -------------------------------------------------------------------------------------

    def remediation(
        self,
        plan: Plan | None,
        playbook_ids: tuple[PlaybookId, ...],
        precases: list[PreCase],
        now: int,
    ) -> Remediation:
        statuses = Counter(pc.status for pc in precases)
        pending = statuses["open"] + statuses["remediating"]
        verifying = statuses["verifying"]
        state = remediation_state(plan, pending, verifying)
        if plan is not None:
            if state == "done" and plan.finished_at is None:
                plan.finished_at = now
            elif state == "running":
                plan.finished_at = None
        ids = {pc.id for pc in precases}
        return Remediation(
            playbook_ids=list(plan.playbook_ids if plan is not None else playbook_ids),
            state=state,
            needs_approval=plan.needs_approval if plan is not None else False,
            approval_reasons=list(plan.reasons) if plan is not None else [],
            total=len(precases),
            pending=pending,
            verifying=verifying,
            retried=len(plan.retried & ids) if plan is not None else 0,
            verified=statuses["resolved"],
            escalated=statuses["escalated"],
            approval=plan.approval if plan is not None else None,
            credit_sar=CREDIT_SAR if "PB-08" in playbook_ids else None,
            started_at=plan.started_at if plan is not None else None,
            finished_at=plan.finished_at if plan is not None and state == "done" else None,
        )

    def playbook_models(self) -> list[Playbook]:
        return [
            Playbook(
                id=s.id,
                action=s.action,
                verify=s.verify,
                risk=s.risk,
                runs_at=s.runs_at,
                auto=s.auto,
                enabled=self.enabled[s.id],
                runs=self.runs[s.id],
            )
            for s in PLAYBOOKS.values()
        ]


def _primary(playbook_ids: Iterable[PlaybookId]) -> PlaybookId:
    ids = list(playbook_ids)
    return next((p for p in ids if p not in SIDE_PLAYBOOKS), ids[0])
