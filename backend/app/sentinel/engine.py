"""`SentinelEngine`: all of Sentinel's state and the fast/slow loops (docs/sentinel/DESIGN.md §4).

Single-threaded and mutable; the runtime wraps it in a lock. Time is always passed in (`now`, epoch
ms), so a fake clock drives it deterministically. Construction is free: nothing is generated until
`reset` (or the first `inject`), and `tick` is a no-op until then.

One fast tick, in order: release due scheduled events and the background feed -> slow pass if due
(cohort stats, SIL-01 scan) -> Loop A (due expectations) -> attribute and open pre-cases -> group
and publish incidents at 5 -> remediation step -> verify step -> incident status, remediation and
notifications. Commands (approve, kill switch, remediate, verify, reject) apply between ticks.
"""

import heapq
from collections import Counter, deque
from collections.abc import Iterable
from dataclasses import dataclass, field

from app.domain.types import Localized
from app.sentinel.attribution import Signals, attribute, confidence, owner_token
from app.sentinel.cohorts import (
    CaptureRecord,
    ChangeRecord,
    CodeRecord,
    CohortStat,
    RollupRecord,
    cell_ratio,
    cell_state,
    comparison_rows,
    correlate_change,
    esim_stats,
    payment_stats,
    silent_scan,
    silent_stats,
)
from app.sentinel.generator import (
    BACKGROUND_FLOWS_PER_SECOND,
    MIN,
    SEED,
    CellHealth,
    Population,
    background_batch,
    build_population,
    inject_events,
    outcome_events,
)
from app.sentinel.incidents import (
    PUBLISH_AT,
    IncidentRecord,
    PrecaseSignals,
    build_facts,
    derive_status,
    expectation_evidence,
    signature,
    silent_evidence,
)
from app.sentinel.invariants import RULES, ExpectationBook, Rule, cohort_key, cohort_of
from app.sentinel.journeys import (
    Expectation,
    Journey,
    apply,
    journey_from_event,
    journey_from_template,
)
from app.sentinel.metrics import assumptions, compute_counters, compute_metrics
from app.sentinel.models import (
    DEFECTS,
    TERMINAL_STATUSES,
    DefectId,
    EvidenceItem,
    Incident,
    IncidentDetail,
    IncidentOpenedNotice,
    InjectResponse,
    LiveInfo,
    Notice,
    Playbook,
    PlaybookId,
    PreCase,
    PrecaseOpenedNotice,
    RuleId,
    SentinelCounters,
    SentinelEvent,
    SentinelEventLine,
    SentinelMetrics,
    SentinelSnapshot,
    TickerMark,
)
from app.sentinel.notifications import credited, message, preview, template_for
from app.sentinel.playbooks import NotifyKind, Plan, Remediator

FAST_LOOP_MS = 500
SLOW_LOOP_MS = 5_000
EVENT_BUFFER = 5_000
TICKER_SIZE = 30
SNAPSHOT_INCIDENTS = 4
SNAPSHOT_PRECASES = 20
HUMAN_QUEUE_SIZE = 50
RATE_WINDOW_MS = 5_000
APN_REJECT_LOOKBACK = 10 * MIN
MAX_BACKGROUND_FLOWS_PER_TICK = 30
# The journey step whose repeated failures make a line "bad" (lineBad, §5.1).
RULE_STEP: dict[RuleId, str] = {
    "INV-01": "order",
    "INV-02": "provisioning",
    "INV-04": "esim.download",
    "INV-05": "line",
    "SIL-01": "session",
}
# Cohort statistics per rule; COH-01 is INV-04's statistic.
STATS_RULE: dict[RuleId, RuleId] = {"COH-01": "INV-04"}


class AlreadyInjected(Exception):
    """Each defect is injected at most once per reset, so the numbers stay exact."""


class UnknownId(LookupError):
    """No incident, pre-case or playbook with that id."""


@dataclass(slots=True)
class IngestResult:
    accepted: int = 0
    duplicates: int = 0


@dataclass(slots=True)
class TickResult:
    changed: bool = False
    notices: list[Notice] = field(default_factory=list)
    opened: list[str] = field(default_factory=list)  # pre-case ids opened this tick
    published: list[str] = field(default_factory=list)  # incident ids published this tick


@dataclass(slots=True)
class Violation:
    """An overdue expectation or a silent line: a pre-case unless idempotency says no."""

    rule_id: RuleId
    subscriber_id: str
    first_event_at: int
    breach_at: int
    cohort: dict[str, str]
    cohort_key: str
    evidence: list[EvidenceItem]
    event_ids: list[str]
    order_id: str | None = None


def _label(event: SentinelEvent) -> str | None:
    """Language-neutral tokens only, joined by " · " (§3.9)."""
    kind = event.type
    if kind.startswith(("payment.", "order.", "charge.", "credit.")):
        tokens = [event.payment_route]
    elif kind.startswith(("esim.", "line.enabled")):
        vendor = f"pool {event.esim_vendor}" if event.esim_vendor else None
        tokens = [event.device_model, event.firmware, vendor]
    elif kind == "usage.rollup":
        tokens = [event.plan_family, event.apn_profile]
    elif kind in ("deploy.completed", "config.changed"):
        change_id = event.payload.get("changeId")
        tokens = [change_id if isinstance(change_id, str) else None]
    else:
        tokens = [event.device_model, event.cell_id]
    label = " · ".join(t for t in tokens if t)
    return label or None


class SentinelEngine:
    def __init__(self, seed: int = SEED, *, background: bool = True) -> None:
        self.seed = seed
        self.background = background
        self.ready = False
        self.population: Population | None = None

    # Lifecycle --------------------------------------------------------------------------------

    def reset(self, now: int) -> None:
        """Fresh seeded population, all state cleared."""
        pop = build_population(self.seed)
        self.population = pop
        self.journeys: dict[str, Journey] = {
            t.subscriber_id: journey_from_template(t, now) for t in pop.subscribers
        }
        self.cells: dict[str, CellHealth] = dict(pop.cells)
        self.book = ExpectationBook()
        self.precases: dict[str, PreCase] = {}
        self.precase_signals: dict[str, PrecaseSignals] = {}
        self.precase_order: dict[str, str | None] = {}
        self.groups: dict[str, IncidentRecord] = {}
        self.incidents: dict[str, IncidentRecord] = {}
        self.changes: list[ChangeRecord] = []
        self.stats: dict[RuleId, dict[str, CohortStat]] = {}
        self.injected: dict[DefectId, bool] = dict.fromkeys(DEFECTS, False)
        self.anchor: int | None = None
        self.events_processed = 0
        self._captures: dict[str, CaptureRecord] = {}
        self._codes: dict[str, CodeRecord] = {}
        self._rollups: dict[str, RollupRecord] = {}
        self._rollup_subscribers: set[str] = set()
        self._last_precase: dict[tuple[RuleId, str], str] = {}
        self._seen: set[str] = set()
        self._buffer: deque[SentinelEvent] = deque(maxlen=EVENT_BUFFER)
        self._marks: dict[str, TickerMark] = {}
        self._rate: deque[int] = deque()
        self._scheduled: list[tuple[int, int, SentinelEvent]] = []
        self._scheduled_seq = 0
        self._precase_seq = 0
        self._incident_seq = 0
        self._slow_at: int | None = None
        self._slow_due = True
        self._bg_tick = 0
        self._bg_last = now
        self._bg_credit = 0.0
        self._reset_at = now
        self.notifications_sent = 0
        self._last_sent: dict[str, int] = {}
        self._first_fixing: dict[str, int] = {}
        self.remediator = Remediator(
            self.precases,
            self._outcomes,
            self.schedule,
            self._close,
            lambda pid: self.precase_order.get(pid),
        )
        self.ready = True

    def _pop(self) -> Population:
        assert self.population is not None
        return self.population

    # Ingest -----------------------------------------------------------------------------------

    def ingest(
        self, events: Iterable[SentinelEvent], now: int, *, live: bool = True
    ) -> IngestResult:
        """Store and apply a batch, oldest first; a repeated event id is counted, not applied."""
        result = IngestResult()
        for event in sorted(events, key=lambda e: e.ts):
            if event.event_id in self._seen:
                result.duplicates += 1
                continue
            self._seen.add(event.event_id)
            self._apply(event, now)
            result.accepted += 1
            if live:
                self._rate.append(now)
        return result

    def schedule(self, events: Iterable[SentinelEvent]) -> None:
        """Events that happen later (feed follow-ups, verify outcomes): released at their ts."""
        for event in events:
            self._scheduled_seq += 1
            heapq.heappush(self._scheduled, (event.ts, self._scheduled_seq, event))

    def _apply(self, event: SentinelEvent, now: int) -> None:
        self.events_processed += 1
        self._buffer.append(event)
        if event.type in ("deploy.completed", "config.changed"):
            self._record_change(event)
            return
        if event.subscriber_id is None:
            return
        journey = self.journeys.get(event.subscriber_id)
        if journey is None:
            journey = self.journeys[event.subscriber_id] = journey_from_event(event)
        apply(event, journey, now)
        if not event.event_id.startswith("bg-"):
            self._record(event, journey)
        self.book.on_event(event, journey, now)
        if self.remediator.observe(event):
            self._marks[event.event_id] = "fix"

    def _record_change(self, event: SentinelEvent) -> None:
        self._marks[event.event_id] = "change"
        p = event.payload
        self.changes.append(
            ChangeRecord(
                change_id=str(p.get("changeId", event.event_id)),
                event_id=event.event_id,
                kind="deploy" if event.type == "deploy.completed" else "config",
                at=event.ts,
                owner=str(p.get("owner", "soob")),
                component=str(p.get("component", "")),
                scope_dim=str(p.get("scopeDim", "")),
                scope_value=str(p.get("scopeValue", "")),
                summary=Localized(en=str(p.get("summaryEn", "")), ar=str(p.get("summaryAr", ""))),
            )
        )

    def _record(self, event: SentinelEvent, journey: Journey) -> None:
        """Planted and live events feed the cohort statistics; the background feed never does."""
        key = event.order_id or journey.subscriber_id
        match event.type:
            case "payment.captured":
                self._captures[key] = CaptureRecord(event.ts, journey.payment_route)
            case "order.created":
                if key in self._captures:
                    self._captures[key].has_order = True
            case "esim.code_issued":
                c = journey.cohort
                self._codes[key] = CodeRecord(event.ts, c.device_model, c.firmware, c.esim_vendor)
            case "esim.download_failed":
                code = self._codes.get(key)
                if code is not None and not code.completed:
                    code.first_failed = True
            case "esim.download_completed":
                if key in self._codes:
                    self._codes[key].completed = True
            case "usage.rollup":
                c = journey.cohort
                silent = journey.sessions_7d == 0 and journey.attach_days_7d >= 1
                self._rollups[journey.subscriber_id] = RollupRecord(
                    event.ts, c.plan_family, c.apn_profile, silent
                )
                self._rollup_subscribers.add(journey.subscriber_id)

    # Demo control -----------------------------------------------------------------------------

    def inject(self, defect: DefectId, now: int) -> InjectResponse:
        """Ingest one planted defect, back-dated from `now`. Detection happens on the next tick."""
        if not self.ready:
            self.reset(now)
        if self.injected[defect]:
            raise AlreadyInjected(defect)
        events = inject_events(self._pop(), defect, now)
        self.ingest(events, now, live=False)
        self.injected[defect] = True
        self.anchor = now
        self._slow_due = True
        return InjectResponse(defect=defect, events=len(events), at=now)

    # The fast tick ----------------------------------------------------------------------------

    def tick(self, now: int) -> TickResult:
        result = TickResult()
        if not self.ready:
            return result
        released = self._release(now)
        violations: list[Violation] = []
        if self._slow_due or self._slow_at is None or now - self._slow_at >= SLOW_LOOP_MS:
            violations += self._slow_pass(now)
        violations += [self._from_expectation(e) for e in self.book.due(now)]
        opened = self._open_precases(violations, now)
        self._group(opened, now, result)
        self._remediation_step(now, result)
        self._verify_step(now, result)
        self._refresh_incidents(now)
        result.changed = result.changed or released > 0 or bool(opened) or bool(result.notices)
        return result

    def _release(self, now: int) -> int:
        due: list[SentinelEvent] = []
        while self._scheduled and self._scheduled[0][0] <= now:
            due.append(heapq.heappop(self._scheduled)[2])
        if self.background:
            due += self._background(now)
        return self.ingest(due, now).accepted if due else 0

    def _background(self, now: int) -> list[SentinelEvent]:
        elapsed = max(0, now - self._bg_last)
        self._bg_last = now
        self._bg_credit += elapsed * BACKGROUND_FLOWS_PER_SECOND / 1_000
        flows = int(self._bg_credit)
        self._bg_credit -= flows
        flows = min(flows, MAX_BACKGROUND_FLOWS_PER_TICK)
        if flows == 0:
            return []
        self._bg_tick += 1
        batch = background_batch(self._pop(), self._bg_tick, now, flows)
        self.schedule(e for e in batch if e.ts > now)
        return [e for e in batch if e.ts <= now]

    # Slow pass (Loops B and D) ------------------------------------------------------------------

    def _slow_pass(self, now: int) -> list[Violation]:
        self._slow_at = now
        self._slow_due = False
        anchor = self.anchor if self.anchor is not None else now
        self.stats = {
            "INV-01": payment_stats(self._captures.values(), anchor, now),
            "INV-04": esim_stats(self._codes.values(), anchor),
            "SIL-01": silent_stats(self._rollups.values(), anchor),
        }
        candidates = silent_scan(self.journeys[s] for s in sorted(self._rollup_subscribers))
        return [self._from_silent(j) for j in candidates]

    def stats_for(self, rule_id: RuleId) -> dict[str, CohortStat]:
        return self.stats.get(STATS_RULE.get(rule_id, rule_id), {})

    def _from_silent(self, journey: Journey) -> Violation:
        rule = RULES["SIL-01"]
        assert journey.rollup_at is not None and journey.rollup_window_start is not None
        cohort = cohort_of(rule, journey)
        ingested = journey.rollup_ingested_at or journey.rollup_at
        return Violation(
            rule_id="SIL-01",
            subscriber_id=journey.subscriber_id,
            first_event_at=journey.rollup_window_start,
            breach_at=max(journey.rollup_at, ingested),
            cohort=cohort,
            cohort_key=cohort_key(rule, cohort),
            evidence=silent_evidence(
                journey.charged_at,
                journey.charge_event_id,
                journey.rollup_at,
                journey.rollup_event_id,
                journey.attach_days_7d,
            ),
            event_ids=[e for e in (journey.rollup_event_id,) if e],
        )

    def _from_expectation(self, e: Expectation) -> Violation:
        journey = self.journeys[e.subscriber_id]
        failures = list(journey.failure_events)
        return Violation(
            rule_id=e.rule_id,
            subscriber_id=e.subscriber_id,
            first_event_at=e.first_event_at,
            breach_at=e.breach_at,
            cohort=e.cohort,
            cohort_key=e.cohort_key,
            evidence=expectation_evidence(
                e.rule_id, e.trigger_event_id, e.first_event_at, e.overdue_at, failures
            ),
            event_ids=[e.trigger_event_id] + [f[1] for f in failures if f[2] >= e.first_event_at],
            order_id=e.match_key if e.match_key != e.subscriber_id else None,
        )

    # Pre-cases (Loop C) -----------------------------------------------------------------------

    def _blocked(self, rule: Rule, subscriber_id: str, now: int, first_event_at: int) -> bool:
        """Idempotency (§5.3): one live pre-case per rule and subscriber, none within the window
        after the last one was detected, and none for a trigger that happened inside that window
        (the last one may already be fixed by then)."""
        last_id = self._last_precase.get((rule.id, subscriber_id))
        if last_id is None:
            return False
        last = self.precases[last_id]
        return (
            last.status not in TERMINAL_STATUSES
            or now - last.detected_at < rule.window_ms
            or first_event_at - last.detected_at < rule.window_ms
        )

    def _signals(self, rule: Rule, journey: Journey, key: str, now: int) -> PrecaseSignals:
        stat = self.stats_for(rule.id).get(key)
        apn_at = journey.last_apn_reject_at
        signals = Signals(
            cell=cell_state(journey.cell_id, self.cells) if rule.radio else "na",
            cohort_bad=stat.bad if stat is not None else False,
            line_failures=journey.step_failures.get(RULE_STEP.get(rule.id, ""), 0),
            apn_reject=apn_at is not None and now - apn_at <= APN_REJECT_LOOKBACK,
        )
        attribution = attribute(signals, rule, journey.aggregator_id)
        return PrecaseSignals(signals, attribution.row, cell_ratio(journey.cell_id, self.cells))

    def _open_precases(self, violations: list[Violation], now: int) -> list[PreCase]:
        opened: list[PreCase] = []
        for v in violations:
            rule = RULES[v.rule_id]
            if not rule.opens_precases:
                continue
            if self._blocked(rule, v.subscriber_id, now, v.first_event_at):
                continue
            journey = self.journeys[v.subscriber_id]
            sig = self._signals(rule, journey, v.cohort_key, now)
            who = attribute(sig.signals, rule, journey.aggregator_id)
            self._precase_seq += 1
            pc = PreCase(
                id=f"pc_{self._precase_seq:05d}",
                rule_id=rule.id,
                subscriber_id=journey.subscriber_id,
                msisdn_masked=journey.msisdn_masked,
                language=journey.language,
                aggregator_id=journey.aggregator_id,
                cohort_key=v.cohort_key,
                severity=rule.severity,
                first_event_at=v.first_event_at,
                breach_at=v.breach_at,
                detected_at=now,
                latency_ms=now - v.breach_at,
                evidence=v.evidence,
                owner=who.owner,
                owner_aggregator_id=who.owner_aggregator_id,
                basis=who.basis,
                confidence=confidence(who.row, False, 1),
                status="open",
            )
            self.precases[pc.id] = pc
            self.precase_signals[pc.id] = sig
            self.precase_order[pc.id] = v.order_id
            self._last_precase[(rule.id, pc.subscriber_id)] = pc.id
            for event_id in v.event_ids:
                self._marks[event_id] = "violation"
            opened.append(pc)
        return opened

    # Incidents --------------------------------------------------------------------------------

    def _group(self, opened: list[PreCase], now: int, result: TickResult) -> None:
        touched: dict[str, IncidentRecord] = {}
        cohorts: dict[str, dict[str, str]] = {}
        for pc in opened:
            rule = RULES[pc.rule_id]
            sig = signature(
                pc.rule_id, pc.cohort_key, owner_token(pc.owner, pc.owner_aggregator_id)
            )
            if sig not in self.groups:
                journey = self.journeys[pc.subscriber_id]
                cohorts[sig] = cohort_of(rule, journey)
                self.groups[sig] = IncidentRecord(
                    signature=sig,
                    rule_id=pc.rule_id,
                    cohort_key=pc.cohort_key,
                    cohort=cohorts[sig],
                    owner=pc.owner,
                    owner_aggregator_id=pc.owner_aggregator_id,
                )
            record = self.groups[sig]
            record.precase_ids.append(pc.id)
            touched[sig] = record
        for record in touched.values():
            if record.count < PUBLISH_AT:
                continue
            if not record.published:
                self._incident_seq += 1
                record.id = f"inc_{self._incident_seq:03d}"
                record.opened_at = now
                self.incidents[record.id] = record
                result.published.append(record.id)
            self.refresh_facts(record, now)
            if record.id in result.published:
                assert record.facts is not None and record.id is not None
                result.notices.append(
                    IncidentOpenedNotice(
                        incident_id=record.id,
                        rule_id=record.rule_id,
                        title=record.facts.title,
                        owner=record.owner,
                        owner_aggregator_id=record.owner_aggregator_id,
                        blast_radius=record.count,
                        at=now,
                    )
                )
        per_rule = Counter((pc.rule_id, pc.incident_id) for pc in opened)
        for (rule_id, incident_id), count in per_rule.items():
            result.notices.append(
                PrecaseOpenedNotice(rule_id=rule_id, count=count, incident_id=incident_id, at=now)
            )
        result.opened += [pc.id for pc in opened]

    def refresh_facts(self, record: IncidentRecord, now: int) -> None:
        """Compute an incident's facts if it has none or its count changed; frozen otherwise."""
        if record.facts is not None and record.facts.count == record.count:
            return
        mine = [self.precases[p] for p in record.precase_ids]
        stats = self.stats_for(record.rule_id)
        first_seen = min(pc.first_event_at for pc in mine)
        record.facts = build_facts(
            record,
            mine,
            [self.precase_signals[p] for p in record.precase_ids],
            stats.get(record.cohort_key),
            comparison_rows(record.rule_id, record.cohort_key, stats),
            correlate_change(self.changes, record.cohort, first_seen),
            now,
        )
        for pc in mine:
            pc.incident_id = record.id
            pc.confidence = record.facts.confidence

    # Remediation, verification and notifications (§6, §8) ------------------------------------

    def _remediation_step(self, now: int, result: TickResult) -> None:
        """Plan newly published incidents, then run auto, approved and manual actions."""
        rem = self.remediator
        for record in self.incidents.values():
            if record.id is not None and record.id not in rem.plans:
                rem.plan_incident(
                    record.id,
                    RULES[record.rule_id].playbooks,
                    record.precase_ids,
                    record.count,
                    now,
                    result.notices,
                )
                result.changed = True
        for pid in result.opened:
            pc = self.precases[pid]
            rem.track(pc, RULES[pc.rule_id].playbooks)
        if rem.step(now, result.notices):
            result.changed = True

    def _verify_step(self, now: int, result: TickResult) -> None:
        """Resolve on a verify event seen after the action; retry once, then escalate."""
        if self.remediator.verify_step(now, result.notices):
            result.changed = True

    def _outcomes(
        self, playbook_id: PlaybookId, pc: PreCase, at: int, attempt: int
    ) -> list[SentinelEvent]:
        pop = self._pop()
        if pc.subscriber_id not in pop.by_id:
            return []  # a live subscriber: no simulated outcome, so it escalates honestly
        order_id = self.precase_order.get(pc.id)
        return outcome_events(pop, playbook_id, pc.subscriber_id, order_id, at, attempt)

    def _owner(self, pc: PreCase) -> tuple[str, str | None]:
        record = self.incidents.get(pc.incident_id) if pc.incident_id else None
        if record is not None:
            return record.owner, record.owner_aggregator_id
        return pc.owner, pc.owner_aggregator_id

    def _close(self, pc: PreCase, kind: NotifyKind, now: int) -> None:
        """Send the customer's message (simulated: a `notify.sent` event, no text in it)."""
        owner, owner_aggregator_id = self._owner(pc)
        message(pc, kind, now, owner, owner_aggregator_id)  # rendered, then sent
        pc.notified = kind
        self.notifications_sent += 1
        self._last_sent[pc.incident_id or pc.id] = now
        if kind == "fixing":
            self._first_fixing.setdefault(pc.incident_id or pc.id, now)
        event = SentinelEvent.model_construct(
            event_id=f"nt-{pc.id}-{kind}-{self.notifications_sent}",
            ts=now,
            type="notify.sent",
            subscriber_id=pc.subscriber_id,
            msisdn_masked=pc.msisdn_masked,
            aggregator_id=pc.aggregator_id,
            payload={
                "template": template_for(pc.rule_id, credited=credited(pc, kind)),
                "kind": kind,
            },
        )
        self.ingest([event], now, live=False)

    def _plan_of(self, record: IncidentRecord) -> Plan | None:
        return self.remediator.plans.get(record.id) if record.id is not None else None

    def _refresh_incidents(self, now: int) -> None:
        """§6.1: status, remediation and notifications move after publish; facts stay frozen."""
        for record in self.incidents.values():
            assert record.id is not None
            mine = [self.precases[p] for p in record.precase_ids]
            playbook_ids = RULES[record.rule_id].playbooks
            plan = self._plan_of(record)
            record.remediation = self.remediator.remediation(plan, playbook_ids, mine, now)
            executed = any(a.result == "ok" for pc in mine for a in pc.actions)
            record.status = derive_status((pc.status for pc in mine), executed)
            credit_planned = (
                "PB-08" in (plan.playbook_ids if plan is not None else playbook_ids)
                and self.remediator.enabled["PB-08"]
                and not (plan is not None and plan.blocked)
            )
            record.notifications = preview(
                mine,
                credit_planned,
                record.owner,
                record.owner_aggregator_id,
                now,
                self._last_sent.get(record.id),
                self._first_fixing.get(record.id),
            )

    # Commands ---------------------------------------------------------------------------------

    def incident_record(self, incident_id: str) -> IncidentRecord:
        record = self.incidents.get(incident_id)
        if record is None:
            raise UnknownId(f"no incident {incident_id}")
        return record

    def precase(self, precase_id: str) -> PreCase:
        pc = self.precases.get(precase_id)
        if pc is None:
            raise UnknownId(f"no pre-case {precase_id}")
        return pc

    def approve(self, incident_id: str, by: str, now: int) -> Incident:
        """The human approval of an incident's plan; its actions run from the next tick."""
        record = self.incident_record(incident_id)
        self.remediator.approve(incident_id, by, now)
        self._refresh_incidents(now)
        return record.to_model(self.precases)

    def set_playbook(
        self, playbook_id: str, enabled: bool, now: int
    ) -> tuple[Playbook, bool, list[Notice]]:
        """Kill switch. Returns the playbook, whether anything changed, and any escalations."""
        if playbook_id not in self.remediator.enabled:
            raise UnknownId(f"no playbook {playbook_id}")
        pid: PlaybookId = playbook_id
        notices: list[Notice] = []
        changed = self.remediator.set_enabled(pid, enabled, now, notices)
        if changed:
            self._refresh_incidents(now)
        return self.playbook(pid), changed, notices

    def playbook(self, playbook_id: PlaybookId) -> Playbook:
        return next(p for p in self.remediator.playbook_models() if p.id == playbook_id)

    def remediate(self, precase_id: str, by: str, now: int) -> PreCase:
        pc = self.precase(precase_id)
        self.remediator.remediate(pc, RULES[pc.rule_id].playbooks, by, now)
        self._refresh_incidents(now)
        return pc

    def verify(self, precase_id: str, now: int) -> tuple[PreCase, list[Notice]]:
        pc = self.precase(precase_id)
        notices: list[Notice] = []
        self.remediator.verify_now(pc, now, notices)
        self._refresh_incidents(now)
        return pc, notices

    def reject(self, precase_id: str, now: int) -> PreCase:
        pc = self.precase(precase_id)
        self.remediator.reject(pc)
        self._refresh_incidents(now)
        return pc

    # Read API ---------------------------------------------------------------------------------

    def published_incidents(self) -> list[IncidentRecord]:
        """Newest first."""
        return sorted(self.incidents.values(), key=lambda r: (r.opened_at or 0, r.id), reverse=True)

    def incident_models(self) -> list[Incident]:
        return [r.to_model(self.precases) for r in self.published_incidents()]

    def incident_detail(self, incident_id: str) -> IncidentDetail:
        return self.incident_record(incident_id).to_detail(self.precases)

    def metrics(self, cost_per_contact_sar: float) -> SentinelMetrics:
        return compute_metrics(self.precases.values(), self.journeys, cost_per_contact_sar)

    def counters(self) -> SentinelCounters:
        return compute_counters(
            self.precases.values(),
            self.journeys,
            events_processed=self.events_processed,
            incidents_open=sum(1 for r in self.incidents.values() if r.status != "resolved"),
            notifications_sent=self.notifications_sent,
        )

    def snapshot(self, now: int, revision: int, cost_per_contact_sar: float) -> SentinelSnapshot:
        """Everything the Sentinel page needs (§3.8), small: newest incidents and pre-cases only."""
        precases = list(self.precases.values())
        newest = precases[::-1]
        return SentinelSnapshot(
            revision=revision,
            now=now,
            live=LiveInfo(
                subscribers=self.subscribers,
                events_per_second=self.events_per_second(now),
                fast_loop_ms=FAST_LOOP_MS,
                slow_loop_ms=SLOW_LOOP_MS,
            ),
            metrics=compute_metrics(precases, self.journeys, cost_per_contact_sar),
            counters=self.counters(),
            assumptions=assumptions(cost_per_contact_sar),
            ticker=self.ticker(),
            incidents=self.incident_models()[:SNAPSHOT_INCIDENTS],
            recent_precases=[pc.summary() for pc in newest[:SNAPSHOT_PRECASES]],
            human_queue=[pc.summary() for pc in newest if pc.status == "escalated"][
                :HUMAN_QUEUE_SIZE
            ],
            playbooks=self.remediator.playbook_models(),
            injected=dict(self.injected),
        )

    def mark(self, event_id: str, mark: TickerMark) -> None:
        """Colour a ticker line (e.g. "fix" for a playbook's verify event)."""
        self._marks[event_id] = mark

    def ticker(self, limit: int = TICKER_SIZE) -> list[SentinelEventLine]:
        """The newest events, newest first, with language-neutral labels."""
        lines: list[SentinelEventLine] = []
        for event in reversed(self._buffer):
            lines.append(
                SentinelEventLine(
                    event_id=event.event_id,
                    ts=event.ts,
                    type=event.type,
                    subscriber_id=event.subscriber_id,
                    label=_label(event),
                    mark=self._marks.get(event.event_id),
                )
            )
            if len(lines) >= limit:
                break
        return lines

    def events_per_second(self, now: int) -> float:
        """Live and background events over the last 5 s (an inject's burst is not counted),
        or over the time since the reset when that is shorter (so the opening frame is right)."""
        while self._rate and self._rate[0] <= now - RATE_WINDOW_MS:
            self._rate.popleft()
        window = max(1_000, min(RATE_WINDOW_MS, now - self._reset_at))
        return round(len(self._rate) * 1_000 / window, 1)

    @property
    def subscribers(self) -> int:
        return len(self.journeys) if self.ready else 0
