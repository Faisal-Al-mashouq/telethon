"""Per-subscriber journey state (docs/sentinel/DESIGN.md §2.2).

`Journey` is a plain slotted dataclass, not Pydantic: there are 12,000 of them and they never go
on the wire. `apply` is the state machine: it folds one event into a journey and returns nothing.
Expectations ("this follow-up is due by T") are records the invariants module keeps in a heap.
"""

from dataclasses import dataclass, field

from app.domain.types import Locale
from app.sentinel.generator import SubscriberTemplate
from app.sentinel.models import RuleId, SentinelEvent

JourneyState = str  # ordered|paid|provisioning|provisioned|esim_issued|esim_downloaded|...

STATE_BY_EVENT: dict[str, JourneyState] = {
    "order.created": "ordered",
    "payment.captured": "paid",
    "provisioning.started": "provisioning",
    "provisioning.completed": "provisioned",
    "esim.code_issued": "esim_issued",
    "esim.download_completed": "esim_downloaded",
    "line.enabled": "line_enabled",
    "line.attached": "active",
    "session.started": "active",
}
# Failure events and the journey step they count against (lineBad: >= 2 of the same step).
FAILED_STEP: dict[str, str] = {
    "esim.download_failed": "esim.download",
    "session.failed": "session",
    "session.rejected": "session",
    "port.rejected": "port",
}
MAX_FAILURE_EVIDENCE = 3


@dataclass(frozen=True, slots=True)
class CohortKey:
    device_model: str
    firmware: str
    esim_vendor: str
    plan_family: str
    region: str
    apn_profile: str


@dataclass(slots=True)
class Journey:
    subscriber_id: str
    msisdn_masked: str
    language: Locale
    aggregator_id: str
    cohort: CohortKey
    cell_id: str
    line_since: int
    state: JourneyState
    state_entered_at: int
    bundle_active: bool
    charged_at: int | None
    attach_days_7d: int
    sessions_7d: int
    last_session_at: int | None
    payment_route: str = ""
    step_failures: dict[str, int] = field(default_factory=dict)
    # (step, event id, ts) of the newest failures, for pre-case evidence.
    failure_events: list[tuple[str, str, int]] = field(default_factory=list)
    contacts: int = 0
    contact_times: list[int] = field(default_factory=list)
    ticket_times: list[int] = field(default_factory=list)
    last_apn_reject_at: int | None = None
    rollup_at: int | None = None
    rollup_window_start: int | None = None
    rollup_ingested_at: int | None = None
    rollup_event_id: str | None = None
    charge_event_id: str | None = None
    credits_sar: float = 0.0

    def contacted_since(self, ts: int) -> bool:
        """Any inbound contact or ticket at or after `ts` (contacts deflected, §6 policy 6)."""
        return any(t >= ts for t in self.contact_times) or any(t >= ts for t in self.ticket_times)


def journey_from_template(t: SubscriberTemplate, now: int) -> Journey:
    return Journey(
        subscriber_id=t.subscriber_id,
        msisdn_masked=t.msisdn_masked,
        language=t.language,
        aggregator_id=t.aggregator_id,
        cohort=CohortKey(
            t.device_model, t.firmware, t.esim_vendor, t.plan_family, t.region, t.apn_profile
        ),
        cell_id=t.cell_id,
        line_since=now - t.line_age_ms,
        state="active",
        state_entered_at=now - t.line_age_ms,
        bundle_active=True,
        charged_at=now - t.charged_ago_ms,
        attach_days_7d=t.attach_days_7d,
        sessions_7d=t.sessions_7d,
        last_session_at=now - t.last_session_ago_ms,
        payment_route=t.payment_route,
    )


def journey_from_event(event: SentinelEvent) -> Journey:
    """A journey for a subscriber Sentinel has not seen (live ingest): what the event says."""
    assert event.subscriber_id is not None
    return Journey(
        subscriber_id=event.subscriber_id,
        msisdn_masked=event.msisdn_masked or "",
        language="ar",
        aggregator_id=event.aggregator_id or "",
        cohort=CohortKey(
            event.device_model or "",
            event.firmware or "",
            event.esim_vendor or "",
            event.plan_family or "",
            event.region or "",
            event.apn_profile or "",
        ),
        cell_id=event.cell_id or "",
        line_since=event.ts,
        state="new",
        state_entered_at=event.ts,
        bundle_active=False,
        charged_at=None,
        attach_days_7d=0,
        sessions_7d=0,
        last_session_at=None,
        payment_route=event.payment_route or "",
    )


def _int(value: object, default: int = 0) -> int:
    return int(value) if isinstance(value, int | float) and not isinstance(value, bool) else default


def apply(event: SentinelEvent, journey: Journey, ingested_at: int) -> None:
    """Fold one event into the subscriber's journey."""
    kind = event.type
    if kind in STATE_BY_EVENT:
        journey.state = STATE_BY_EVENT[kind]
        journey.state_entered_at = event.ts
    if event.cell_id:
        journey.cell_id = event.cell_id
    if event.payment_route:
        journey.payment_route = event.payment_route
    if kind in FAILED_STEP:
        step = FAILED_STEP[kind]
        journey.step_failures[step] = journey.step_failures.get(step, 0) + 1
        journey.failure_events.append((step, event.event_id, event.ts))
        del journey.failure_events[:-MAX_FAILURE_EVIDENCE]
    match kind:
        case "session.started":
            journey.last_session_at = max(journey.last_session_at or 0, event.ts)
            journey.sessions_7d += 1  # a fixed silent line is no longer silent
        case "session.rejected" if event.payload.get("cause") == "apn":
            journey.last_apn_reject_at = event.ts
        case "usage.rollup":
            journey.sessions_7d = _int(event.payload.get("sessions7d"))
            journey.attach_days_7d = _int(event.payload.get("attachDays7d"))
            journey.rollup_at = event.ts
            journey.rollup_window_start = _int(event.payload.get("windowStart"), event.ts)
            journey.rollup_ingested_at = ingested_at
            journey.rollup_event_id = event.event_id
        case "charge.applied":
            journey.charged_at = max(journey.charged_at or 0, event.ts)
            journey.bundle_active = True
            journey.charge_event_id = event.event_id
        case "credit.issued":
            journey.credits_sar += _int(event.payload.get("amountSar"))
        case "contact.inbound":
            journey.contacts += 1
            journey.contact_times.append(event.ts)
        case "ticket.opened":
            journey.contacts += 1
            journey.ticket_times.append(event.ts)


@dataclass(slots=True)
class Expectation:
    """ "This follow-up is due by T": registered by a trigger, satisfied by its follow-up."""

    rule_id: RuleId
    subscriber_id: str
    match_key: str  # the order id, else the subscriber id
    trigger_event_id: str
    first_event_at: int  # the trigger's ts
    overdue_at: int  # first_event_at + window
    breach_at: int  # max(overdue_at, trigger ingested_at)
    cohort: dict[str, str]
    cohort_key: str
    satisfied: bool = False
