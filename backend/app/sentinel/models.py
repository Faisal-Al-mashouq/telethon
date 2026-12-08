"""Sentinel's JSON shapes (docs/sentinel/DESIGN.md §2, §3.9) and the ingest guardrails (§11).

Every model is a `CamelModel`, so the wire is camelCase and an absent optional is left out of the
JSON (`dump`/`exclude_none`), never sent as null. Dict keys are not touched by the alias
generator, so every key that reaches the wire is written camelCase here (the `DIM_*` constants).
"""

import re
from typing import Literal

from pydantic import Field, ValidationInfo, field_validator

from app.domain.types import CamelModel, Locale, Localized

EventType = Literal[
    "payment.captured",
    "order.created",
    "order.completed",
    "provisioning.started",
    "provisioning.completed",
    "esim.code_issued",
    "esim.download_failed",
    "esim.download_completed",
    "line.enabled",
    "line.attached",
    "usage.rollup",
    "session.started",
    "session.failed",
    "session.rejected",
    "port.submitted",
    "port.rejected",
    "identity.callback",
    "charge.applied",
    "credit.issued",
    "deploy.completed",
    "config.changed",
    "notify.sent",
    "contact.inbound",
    "ticket.opened",
]
DefectId = Literal["payment", "esim", "silent", "control"]
RuleId = Literal["INV-01", "INV-02", "INV-04", "INV-05", "COH-01", "SIL-01"]
PlaybookId = Literal[
    "PB-01", "PB-02", "PB-03", "PB-04", "PB-05", "PB-06", "PB-07", "PB-08", "PB-09"
]
SentinelOwner = Literal["soob", "aggregator", "operator", "unknown"]
AttributionBasis = Literal["cell", "cohort", "line", "config", "none"]
PreCaseStatus = Literal[
    "open", "remediating", "verifying", "resolved", "escalated", "false_positive"
]
IncidentStatus = Literal["open", "mitigating", "resolved"]
RemediationState = Literal[
    "idle", "auto_pending", "awaiting_approval", "running", "done", "blocked_kill_switch"
]
ApprovalReason = Literal["blast_radius", "risk_tier", "partner_system"]
SignalState = Literal["high", "normal", "na"]
TickerMark = Literal["violation", "fix", "change"]
EscalationReason = Literal["verify_failed", "kill_switch", "needs_human"]

DEFECTS: tuple[DefectId, ...] = ("payment", "esim", "silent", "control")
TERMINAL_STATUSES: frozenset[PreCaseStatus] = frozenset({"resolved", "escalated", "false_positive"})

# Cohort dimension keys, shared by cohorts, REL-01's scopeDim, incidents and the generator.
DIM_DEVICE_MODEL = "deviceModel"
DIM_FIRMWARE = "firmware"
DIM_ESIM_VENDOR = "esimVendor"
DIM_PAYMENT_ROUTE = "paymentRoute"
DIM_PLAN_FAMILY = "planFamily"
DIM_APN_PROFILE = "apnProfile"
COHORT_DIMS = frozenset(
    {
        DIM_DEVICE_MODEL,
        DIM_FIRMWARE,
        DIM_ESIM_VENDOR,
        DIM_PAYMENT_ROUTE,
        DIM_PLAN_FAMILY,
        DIM_APN_PROFILE,
    }
)

# Soob staff humans (content().people, kind "human", not an aggregator team). Nothing else may
# approve: not the AI reviewers, not a partner's agent or staff, not Sentinel itself (DESIGN §3).
SOOB_APPROVERS = frozenset({"layla", "majed", "platform", "payments"})
SENTINEL_ACTOR = "sentinel"

FORBIDDEN_PAYLOAD_KEYS = frozenset(
    {"msisdn", "phone", "name", "email", "text", "body", "message", "content", "lat", "lon"}
    | {"location"}
)
# A payload key that merely contains one of these words is refused too ("msisdnRaw", "fullName").
FORBIDDEN_PAYLOAD_WORDS = ("msisdn", "phone", "mobile", "email", "name")
MAX_PAYLOAD_KEYS = 16
# 7+ digits, allowing one space, dash, "+" or bracket between them ("055 123 4567",
# "+966-55-123-4567"). Dots are not separators, so a version like "2026.12.09-1" passes.
# Python's \d also matches Arabic-Indic digits: stricter than needed, which is the safe side.
_DIGIT_RUN = re.compile(r"\d(?:[\s\-+()]?\d){6,}")
# A network cell id such as "RUH-07"; never coordinates or free text (DESIGN §11).
_CELL_ID = re.compile(r"^[A-Z]{3}-\d{2,4}$")
_MASK_DIGIT_RUN = re.compile(r"\d{4,}")
# A masked number hides part of the line ("+966 5• ••• ••31" shows 6 digits: country code, the
# first and the last two), so it needs a mask character and at most 6 digits in all.
_MASK_CHARS = re.compile(r"[•*xX]")
_MASK_MAX_DIGITS = 6
_HASHED_ID = re.compile(r"^[0-9a-f]{16}$")

PayloadValue = str | int | float | bool


def _refuse_digit_run(value: str, what: str) -> None:
    if _DIGIT_RUN.search(value):
        raise ValueError(f"{what} must not contain 7 or more digits in a row (a phone number?)")


class SentinelEvent(CamelModel):
    event_id: str = Field(min_length=1, max_length=64)
    ts: int
    type: EventType
    subscriber_id: str | None = None
    msisdn_masked: str | None = None
    order_id: str | None = None
    aggregator_id: str | None = None
    device_model: str | None = None
    firmware: str | None = None
    esim_vendor: str | None = None
    eid: str | None = None
    cell_id: str | None = None
    region: str | None = None
    plan_family: str | None = None
    payment_route: str | None = None
    apn_profile: str | None = None
    payload: dict[str, PayloadValue] = Field(default_factory=dict)

    @field_validator("subscriber_id", "eid")
    @classmethod
    def _hashed(cls, value: str | None) -> str | None:
        if value is not None and not _HASHED_ID.match(value):
            raise ValueError("must be a 16 lowercase hex keyed hash")
        return value

    @field_validator("event_id")
    @classmethod
    def _event_id(cls, value: str) -> str:
        _refuse_digit_run(value, "eventId")
        return value

    @field_validator("msisdn_masked")
    @classmethod
    def _masked(cls, value: str | None) -> str | None:
        if value is None:
            return value
        if _MASK_DIGIT_RUN.search(value):
            raise ValueError("must already be masked (no 4 digits in a row)")
        _refuse_digit_run(value, "msisdnMasked")
        if not _MASK_CHARS.search(value):
            raise ValueError("must already be masked (needs a mask character: • * x)")
        if sum(c.isdigit() for c in value) > _MASK_MAX_DIGITS:
            raise ValueError(f"must already be masked (at most {_MASK_MAX_DIGITS} digits shown)")
        return value

    @field_validator(
        "order_id",
        "aggregator_id",
        "device_model",
        "firmware",
        "esim_vendor",
        "region",
        "plan_family",
        "payment_route",
        "apn_profile",
    )
    @classmethod
    def _free_text(cls, value: str | None, info: ValidationInfo) -> str | None:
        if value is not None:
            _refuse_digit_run(value, str(info.field_name))
        return value

    @field_validator("cell_id")
    @classmethod
    def _cell_id(cls, value: str | None) -> str | None:
        if value is not None and not _CELL_ID.match(value):
            raise ValueError('must be a cell id like "RUH-07", never coordinates')
        return value

    @field_validator("payload")
    @classmethod
    def _payload(cls, value: dict[str, PayloadValue]) -> dict[str, PayloadValue]:
        if len(value) > MAX_PAYLOAD_KEYS:
            raise ValueError(f"payload has more than {MAX_PAYLOAD_KEYS} keys")
        for key, item in value.items():
            lowered = key.lower()
            if lowered in FORBIDDEN_PAYLOAD_KEYS or any(
                word in lowered for word in FORBIDDEN_PAYLOAD_WORDS
            ):
                raise ValueError(f"payload key {key!r} is not allowed (personal data or content)")
            if isinstance(item, str):
                _refuse_digit_run(item, f"payload[{key!r}]")
        return value


class EvidenceItem(CamelModel):
    ts: int
    claim: Localized
    event_id: str | None = None


class ActionRecord(CamelModel):
    playbook_id: PlaybookId
    attempt: Literal[1, 2]
    key: str
    at: int
    by: str
    result: Literal["ok", "failed", "skipped_kill_switch"]
    verified_at: int | None = None


class PreCaseSummary(CamelModel):
    id: str
    rule_id: RuleId
    subscriber_id: str
    msisdn_masked: str
    severity: int = Field(ge=1, le=4)
    detected_at: int
    latency_ms: int
    owner: SentinelOwner
    status: PreCaseStatus
    owner_aggregator_id: str | None = None
    escalation_reason: EscalationReason | None = None
    incident_id: str | None = None


class PreCase(PreCaseSummary):
    language: Locale
    aggregator_id: str
    cohort_key: str
    first_event_at: int
    breach_at: int
    evidence: list[EvidenceItem]
    basis: AttributionBasis
    confidence: float
    actions: list[ActionRecord] = Field(default_factory=list)
    notified: Literal["fixed", "fixing"] | None = None

    def summary(self) -> PreCaseSummary:
        return PreCaseSummary.model_validate(
            {name: getattr(self, name) for name in PreCaseSummary.model_fields}
        )


class Signal(CamelModel):
    state: SignalState
    value: float | None = None
    baseline: float | None = None
    n: int | None = None
    z: float | None = None
    isolated: int | None = None


class Triangulation(CamelModel):
    cell: Signal
    cohort: Signal
    line: Signal
    apn_reject: bool
    row: Literal[1, 2, 3, 4, 5, 6]


class CohortRow(CamelModel):
    label: Localized
    n: int
    affected: int
    rate: float
    baseline: float
    is_incident_cohort: bool


class LinkedChange(CamelModel):
    change_id: str
    kind: Literal["deploy", "config"]
    at: int
    owner: SentinelOwner
    summary: Localized
    lead_ms: int
    owner_aggregator_id: str | None = None


class Approval(CamelModel):
    by: str
    at: int


class Remediation(CamelModel):
    playbook_ids: list[PlaybookId]
    state: RemediationState
    needs_approval: bool = False
    approval_reasons: list[ApprovalReason] = Field(default_factory=list)
    total: int = 0
    pending: int = 0
    verifying: int = 0
    retried: int = 0
    verified: int = 0
    escalated: int = 0
    approval: Approval | None = None
    credit_sar: int | None = None
    started_at: int | None = None
    finished_at: int | None = None


class SentCounts(CamelModel):
    fixed: int = 0
    fixing: int = 0


class SentByLanguage(CamelModel):
    """How many got each message, per stored language (adds up to `SentCounts`)."""

    fixed: dict[Locale, int] = Field(default_factory=dict)
    fixing: dict[Locale, int] = Field(default_factory=dict)


class NotificationPreview(CamelModel):
    fixed: Localized
    fixing: Localized
    sent: SentCounts = Field(default_factory=SentCounts)
    sent_by_language: SentByLanguage = Field(default_factory=SentByLanguage)
    by_language: dict[Locale, int] = Field(default_factory=dict)
    last_sent_at: int | None = None
    # The SMS sender ID: the brand on most of the incident's lines ("NovaMobile").
    sender: str | None = None


class Incident(CamelModel):
    id: str
    signature: str
    rule_id: RuleId
    title: Localized
    summary: Localized
    cohort_key: str
    cohort: dict[str, str]
    status: IncidentStatus
    owner: SentinelOwner
    basis: AttributionBasis
    confidence: float
    first_seen: int
    opened_at: int
    detection_latency_ms: int
    count: int
    blast_radius: int
    triangulation: Triangulation
    cohort_comparison: list[CohortRow]
    evidence: list[EvidenceItem]
    remediation: Remediation
    notifications: NotificationPreview
    owner_aggregator_id: str | None = None
    linked_change: LinkedChange | None = None

    @field_validator("cohort")
    @classmethod
    def _cohort_keys(cls, value: dict[str, str]) -> dict[str, str]:
        unknown = set(value) - COHORT_DIMS
        if unknown:
            raise ValueError(f"unknown cohort dimension(s): {sorted(unknown)}")
        return value


class IncidentDetail(Incident):
    precase_ids: list[str]


class Playbook(CamelModel):
    id: PlaybookId
    action: Localized
    verify: Localized
    risk: Literal["low", "medium"]
    runs_at: Literal["soob", "aggregator"]
    auto: bool
    enabled: bool
    runs: int = 0


class SentinelMetrics(CamelModel):
    contacts_deflected: int
    prevented_value_sar: float
    affected_customers: int
    detection_p50_ms: int | None = None
    auto_fix_rate: float | None = None
    false_positive_rate: float | None = None


class SentinelCounters(CamelModel):
    events_processed: int = 0
    precases_total: int = 0
    precases_open: int = 0
    incidents_open: int = 0
    verified: int = 0
    escalated: int = 0
    inbound_contacts: int = 0
    tickets_opened: int = 0
    notifications_sent: int = 0


class SentinelAssumptions(CamelModel):
    cost_per_contact_sar: float
    deflection_window_hours: int = 24


class LiveInfo(CamelModel):
    subscribers: int
    events_per_second: float
    fast_loop_ms: int
    slow_loop_ms: int


class SentinelEventLine(CamelModel):
    event_id: str
    ts: int
    type: str
    subscriber_id: str | None = None
    label: str | None = None
    mark: TickerMark | None = None


class SentinelSnapshot(CamelModel):
    revision: int
    now: int
    live: LiveInfo
    metrics: SentinelMetrics
    counters: SentinelCounters
    assumptions: SentinelAssumptions
    ticker: list[SentinelEventLine]
    incidents: list[Incident]
    recent_precases: list[PreCaseSummary]
    human_queue: list[PreCaseSummary]
    playbooks: list[Playbook]
    injected: dict[DefectId, bool]


class MetricsResponse(CamelModel):
    """GET /api/sentinel/metrics: the same objects as in the snapshot."""

    metrics: SentinelMetrics
    counters: SentinelCounters
    assumptions: SentinelAssumptions


class IncidentList(CamelModel):
    items: list[Incident]


class PreCaseList(CamelModel):
    items: list[PreCase]
    total: int


class PlaybookList(CamelModel):
    items: list[Playbook]


# Discrete SSE notices (§3.7). The event name carries the type; the data does not.


class PrecaseOpenedNotice(CamelModel):
    rule_id: RuleId
    count: int
    at: int
    incident_id: str | None = None


class IncidentOpenedNotice(CamelModel):
    incident_id: str
    rule_id: RuleId
    title: Localized
    owner: SentinelOwner
    blast_radius: int
    at: int
    owner_aggregator_id: str | None = None


class ActionExecutedNotice(CamelModel):
    playbook_id: PlaybookId
    attempt: Literal[1, 2]
    count: int
    by: str
    at: int
    incident_id: str | None = None


class CaseVerifiedNotice(CamelModel):
    count: int
    at: int
    incident_id: str | None = None


class CaseEscalatedNotice(CamelModel):
    count: int
    reason: EscalationReason
    at: int
    incident_id: str | None = None


Notice = (
    PrecaseOpenedNotice
    | IncidentOpenedNotice
    | ActionExecutedNotice
    | CaseVerifiedNotice
    | CaseEscalatedNotice
)
NOTICE_NAMES: dict[type[CamelModel], str] = {
    PrecaseOpenedNotice: "precase.opened",
    IncidentOpenedNotice: "incident.opened",
    ActionExecutedNotice: "action.executed",
    CaseVerifiedNotice: "case.verified",
    CaseEscalatedNotice: "case.escalated",
}


# Request and response bodies (§3.2 - §3.6).


class IngestRequest(CamelModel):
    events: list[SentinelEvent] = Field(min_length=1, max_length=200)


class IngestResponse(CamelModel):
    accepted: int
    duplicates: int


def _soob_approver(value: str) -> str:
    if value not in SOOB_APPROVERS:
        raise ValueError("must be a Soob staff member who can approve")
    return value


class ApproveRequest(CamelModel):
    approved_by: str

    @field_validator("approved_by")
    @classmethod
    def _approver(cls, value: str) -> str:
        return _soob_approver(value)


class RejectRequest(CamelModel):
    by: str

    @field_validator("by")
    @classmethod
    def _approver(cls, value: str) -> str:
        return _soob_approver(value)


class KillSwitchRequest(CamelModel):
    enabled: bool


class InjectRequest(CamelModel):
    defect: DefectId


class InjectResponse(CamelModel):
    defect: DefectId
    events: int
    at: int
