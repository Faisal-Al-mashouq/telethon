"""The rule registry and Loop A (docs/sentinel/DESIGN.md §2.2, §5.4).

An invariant says "after this trigger, that follow-up must happen within the window". A trigger
registers an `Expectation` in a min-heap ordered by `breach_at`; the follow-up (same order id,
else same subscriber) satisfies it. Each fast tick pops only the expectations that are due.
SIL-01 is not an expectation: the slow pass's silent scan finds it (cohorts.silent_scan).
COH-01 never opens pre-cases: it is the cohort signal for INV-04.
"""

import heapq
from dataclasses import dataclass
from typing import Literal

from app.sentinel.generator import (
    BASELINE_ESIM_FAILURE,
    BASELINE_NO_ORDER,
    BASELINE_SILENT,
    DAY,
    HOUR,
    MIN,
    SECOND,
)
from app.sentinel.journeys import Expectation, Journey
from app.sentinel.models import (
    DIM_APN_PROFILE,
    DIM_DEVICE_MODEL,
    DIM_ESIM_VENDOR,
    DIM_FIRMWARE,
    DIM_PAYMENT_ROUTE,
    DIM_PLAN_FAMILY,
    EventType,
    PlaybookId,
    RuleId,
    SentinelEvent,
)


@dataclass(frozen=True, slots=True)
class Rule:
    id: RuleId
    window_ms: int
    severity: int  # 1..4; 0 for a signal that never opens pre-cases
    step_owner: Literal["soob", "aggregator"]
    dims: tuple[str, ...]  # cohort dimensions (DIM_* keys), in cohort-key order
    playbooks: tuple[PlaybookId, ...]
    trigger: EventType | None = None
    follow_up: EventType | None = None
    radio: bool = True  # False: no radio part, the cell signal is "na"
    baseline: float | None = None  # seeded p0 for cohortBad; None: no cohort statistic
    opens_precases: bool = True


ESIM_DIMS = (DIM_DEVICE_MODEL, DIM_FIRMWARE, DIM_ESIM_VENDOR)
RULES: dict[RuleId, Rule] = {
    "INV-01": Rule(
        "INV-01",
        60 * SECOND,
        3,
        "soob",
        (DIM_PAYMENT_ROUTE,),
        ("PB-01",),
        trigger="payment.captured",
        follow_up="order.created",
        radio=False,
        baseline=BASELINE_NO_ORDER,
    ),
    "INV-02": Rule(
        "INV-02",
        5 * MIN,
        3,
        "aggregator",
        (DIM_PLAN_FAMILY,),
        ("PB-05",),
        trigger="order.completed",
        follow_up="provisioning.completed",
        radio=False,
    ),
    "INV-04": Rule(
        "INV-04",
        10 * MIN,
        3,
        "aggregator",
        ESIM_DIMS,
        ("PB-03",),
        trigger="esim.code_issued",
        follow_up="esim.download_completed",
        baseline=BASELINE_ESIM_FAILURE,
    ),
    "INV-05": Rule(
        "INV-05",
        2 * MIN,
        3,
        "aggregator",
        ESIM_DIMS,
        ("PB-05",),
        trigger="esim.download_completed",
        follow_up="line.enabled",
    ),
    "SIL-01": Rule(
        "SIL-01",
        7 * DAY,
        2,
        "aggregator",
        (DIM_PLAN_FAMILY, DIM_APN_PROFILE),
        ("PB-04", "PB-08"),
        baseline=BASELINE_SILENT,
    ),
    "COH-01": Rule(
        "COH-01",
        2 * HOUR,
        0,
        "aggregator",
        ESIM_DIMS,
        (),
        baseline=BASELINE_ESIM_FAILURE,
        opens_precases=False,
    ),
}
EXPECTATION_RULES = tuple(r for r in RULES.values() if r.trigger and r.follow_up)
RULES_BY_TRIGGER: dict[str, tuple[Rule, ...]] = {}
RULES_BY_FOLLOW_UP: dict[str, tuple[Rule, ...]] = {}
for _rule in EXPECTATION_RULES:
    assert _rule.trigger is not None and _rule.follow_up is not None
    RULES_BY_TRIGGER[_rule.trigger] = (*RULES_BY_TRIGGER.get(_rule.trigger, ()), _rule)
    RULES_BY_FOLLOW_UP[_rule.follow_up] = (*RULES_BY_FOLLOW_UP.get(_rule.follow_up, ()), _rule)


def cohort_of(rule: Rule, journey: Journey, event: SentinelEvent | None = None) -> dict[str, str]:
    """The rule's cohort dimensions for this subscriber: the event's values, else the journey's."""
    from_journey = {
        DIM_DEVICE_MODEL: journey.cohort.device_model,
        DIM_FIRMWARE: journey.cohort.firmware,
        DIM_ESIM_VENDOR: journey.cohort.esim_vendor,
        DIM_PLAN_FAMILY: journey.cohort.plan_family,
        DIM_APN_PROFILE: journey.cohort.apn_profile,
        DIM_PAYMENT_ROUTE: journey.payment_route,
    }
    from_event: dict[str, str | None] = {}
    if event is not None:
        from_event = {
            DIM_DEVICE_MODEL: event.device_model,
            DIM_FIRMWARE: event.firmware,
            DIM_ESIM_VENDOR: event.esim_vendor,
            DIM_PLAN_FAMILY: event.plan_family,
            DIM_APN_PROFILE: event.apn_profile,
            DIM_PAYMENT_ROUTE: event.payment_route,
        }
    return {dim: from_event.get(dim) or from_journey[dim] or "?" for dim in rule.dims}


def cohort_key(rule: Rule, cohort: dict[str, str]) -> str:
    """`Card · PSP-2`, `Galaxy A56 5G|A566BXXS6CZK2|poolB`, `Data-XL|apn-v14` (§5.3).
    Parts are joined by `|` only, so labels may hold spaces and `·`."""
    parts = [f"pool{cohort[d]}" if d == DIM_ESIM_VENDOR else cohort[d] for d in rule.dims]
    return "|".join(parts)


def _match_key(event: SentinelEvent) -> str:
    return event.order_id or event.subscriber_id or event.event_id


class ExpectationBook:
    """Open expectations, keyed for follow-ups and heaped by breach time."""

    def __init__(self) -> None:
        self._open: dict[tuple[RuleId, str], Expectation] = {}
        self._heap: list[tuple[int, int, Expectation]] = []
        self._seq = 0

    def __len__(self) -> int:
        return len(self._open)

    def on_event(self, event: SentinelEvent, journey: Journey, ingested_at: int) -> None:
        """Satisfy what this event follows up, then register what it triggers."""
        key = _match_key(event)
        for rule in RULES_BY_FOLLOW_UP.get(event.type, ()):
            expectation = self._open.pop((rule.id, key), None)
            if expectation is not None:
                expectation.satisfied = True
        for rule in RULES_BY_TRIGGER.get(event.type, ()):
            self._register(rule, event, journey, key, ingested_at)

    def _register(
        self, rule: Rule, event: SentinelEvent, journey: Journey, key: str, ingested_at: int
    ) -> None:
        overdue_at = event.ts + rule.window_ms
        cohort = cohort_of(rule, journey, event)
        expectation = Expectation(
            rule_id=rule.id,
            subscriber_id=journey.subscriber_id,
            match_key=key,
            trigger_event_id=event.event_id,
            first_event_at=event.ts,
            overdue_at=overdue_at,
            breach_at=max(overdue_at, ingested_at),
            cohort=cohort,
            cohort_key=cohort_key(rule, cohort),
        )
        previous = self._open.get((rule.id, key))
        if previous is not None:
            previous.satisfied = True  # a repeated trigger restarts the clock
        self._open[(rule.id, key)] = expectation
        self._seq += 1
        heapq.heappush(self._heap, (expectation.breach_at, self._seq, expectation))

    def due(self, now: int) -> list[Expectation]:
        """Pop every unsatisfied expectation whose breach time has come (Loop A)."""
        violations: list[Expectation] = []
        while self._heap and self._heap[0][0] <= now:
            _, _, expectation = heapq.heappop(self._heap)
            if expectation.satisfied:
                continue
            self._open.pop((expectation.rule_id, expectation.match_key), None)
            violations.append(expectation)
        return violations


def due_violations(book: ExpectationBook, now: int) -> list[Expectation]:
    """Loop A: the expectations that are overdue at `now`, oldest breach first."""
    return book.due(now)
