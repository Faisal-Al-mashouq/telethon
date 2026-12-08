"""The six metrics and the live counters (docs/sentinel/DESIGN.md §7), from the engine's stores.

An optional metric with no data is left out (absent in the JSON, never null): `detectionP50Ms` and
`falsePositiveRate` until the first pre-case, `autoFixRate` until an automatically fixed pre-case
has resolved or escalated.
"""

from collections.abc import Iterable, Mapping
from statistics import median

from app.sentinel.journeys import Journey
from app.sentinel.models import (
    SENTINEL_ACTOR,
    PreCase,
    SentinelAssumptions,
    SentinelCounters,
    SentinelMetrics,
)

DEFLECTION_WINDOW_HOURS = 24
NON_TERMINAL = frozenset({"open", "remediating", "verifying"})


def _first_affected(precases: list[PreCase]) -> dict[str, int]:
    first: dict[str, int] = {}
    for pc in precases:
        first[pc.subscriber_id] = min(
            first.get(pc.subscriber_id, pc.first_event_at), pc.first_event_at
        )
    return first


def _contacted(journey: Journey | None, since: int) -> bool:
    return journey is not None and journey.contacted_since(since)


def compute_metrics(
    precases: Iterable[PreCase], journeys: Mapping[str, Journey], cost_per_contact_sar: float
) -> SentinelMetrics:
    items = list(precases)
    deflected = sum(
        1
        for pc in items
        if pc.status == "resolved"
        and any(a.verified_at is not None for a in pc.actions)
        and not _contacted(journeys.get(pc.subscriber_id), pc.first_event_at)
    )
    auto = [
        pc
        for pc in items
        if pc.status in ("resolved", "escalated")
        and any(a.by == SENTINEL_ACTOR and a.result == "ok" for a in pc.actions)
    ]
    return SentinelMetrics(
        contacts_deflected=deflected,
        prevented_value_sar=deflected * cost_per_contact_sar,
        affected_customers=len({pc.subscriber_id for pc in items}),
        detection_p50_ms=round(median(pc.latency_ms for pc in items)) if items else None,
        auto_fix_rate=(
            sum(1 for pc in auto if pc.status == "resolved") / len(auto) if auto else None
        ),
        false_positive_rate=(
            sum(1 for pc in items if pc.status == "false_positive") / len(items) if items else None
        ),
    )


def compute_counters(
    precases: Iterable[PreCase],
    journeys: Mapping[str, Journey],
    *,
    events_processed: int,
    incidents_open: int,
    notifications_sent: int,
) -> SentinelCounters:
    items = list(precases)
    contacts = tickets = 0
    for subscriber_id, since in _first_affected(items).items():
        journey = journeys.get(subscriber_id)
        if journey is None:
            continue
        contacts += sum(1 for t in journey.contact_times if t >= since)
        tickets += sum(1 for t in journey.ticket_times if t >= since)
    return SentinelCounters(
        events_processed=events_processed,
        precases_total=len(items),
        precases_open=sum(1 for pc in items if pc.status in NON_TERMINAL),
        incidents_open=incidents_open,
        verified=sum(1 for pc in items if pc.status == "resolved"),
        escalated=sum(1 for pc in items if pc.status == "escalated"),
        inbound_contacts=contacts,
        tickets_opened=tickets,
        notifications_sent=notifications_sent,
    )


def assumptions(cost_per_contact_sar: float) -> SentinelAssumptions:
    return SentinelAssumptions(
        cost_per_contact_sar=cost_per_contact_sar, deflection_window_hours=DEFLECTION_WINDOW_HOURS
    )
