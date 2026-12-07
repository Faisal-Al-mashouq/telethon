"""The CaseRelay domain model: a port of frontend/src/data/types.ts and state.ts.

Python names are snake_case; the JSON on the wire uses the same camelCase keys as the TypeScript.
An absent optional field is `None` here and missing from the JSON, as `undefined` is in TypeScript.
"""

from typing import Annotated, Any, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        validate_by_name=True,
        validate_by_alias=True,
        serialize_by_alias=True,
        extra="forbid",
    )


def dump(model: BaseModel) -> dict[str, Any]:
    """The model as the front end sees it: camelCase keys, absent optionals left out."""
    return model.model_dump(mode="json", by_alias=True, exclude_none=True)


Locale = Literal["en", "ar"]
OwnerKind = Literal["soob", "aggregator", "customer", "unknown"]
ScenarioId = Literal[1, 2, 3, 4, 5, 6, 7]
# JSON object keys are strings, so maps keyed by scenario arrive as "1".."7".
ScenarioKey = Annotated[ScenarioId, BeforeValidator(lambda v: int(v) if isinstance(v, str) else v)]
Channel = Literal["chat", "voice"]


class Localized(CamelModel):
    en: str
    ar: str

    def get(self, locale: Locale) -> str:
        return self.en if locale == "en" else self.ar


class Aggregator(CamelModel):
    id: str
    name: Localized
    sla_hours: int
    agent_connected: bool
    mcp_endpoint: str


class Customer(CamelModel):
    id: str
    name: Localized
    phone: str
    language: Locale
    city: Localized


class Order(CamelModel):
    id: str
    customer_id: str
    aggregator_id: str
    product: Localized
    plain_label: Localized
    plain_detail: Localized
    purchased_minutes_ago: int


class InvestigationStep(CamelModel):
    # Seconds after the investigation starts; some steps land on the half second.
    at: int | float
    label: Localized


class TraceSpan(CamelModel):
    id: str
    name: str
    service: str
    side: Literal["soob", "aggregator"]
    start_ms: int
    duration_ms: int
    status: Literal["ok", "error"]
    depth: int
    note: str | None = None


class LogLine(CamelModel):
    offset_ms: int
    level: Literal["info", "warn", "error"]
    service: str
    message: str


class MetricSeries(CamelModel):
    label: Localized
    unit: str
    points: list[float]
    spike_from: int | None = None


class PeerRow(CamelModel):
    """How many of one aggregator's orders passed a step, out of those that reached it."""

    aggregator_id: str
    ok: int
    total: int


class PeerComparison(CamelModel):
    """The same step, through the same Soob flow, at every aggregator over the same window."""

    label: Localized
    rows: list[PeerRow]


class Evidence(CamelModel):
    trace_id: str
    trace: list[TraceSpan]
    logs: list[LogLine]
    metric: MetricSeries
    peers: PeerComparison | None = None


class Verdict(CamelModel):
    owner: OwnerKind
    aggregator_id: str | None = None
    confidence: float
    title: Localized
    description: Localized


class Scenario(CamelModel):
    id: ScenarioId
    title: Localized
    customer_statement: Localized
    investigation: list[InvestigationStep]
    verdict: Verdict
    evidence: Evidence
    customer_update: Localized
    customer_ack: Localized
    fix_note: Localized


CaseStage = Literal["investigating", "review", "with_owner", "fixed", "rejected"]
HumanActionKind = Literal[
    "approved",
    "covered",
    "edited",
    "rejected",
    "reassigned",
    "revealed",
    "fix_posted",
    # The aggregator said the fault isn't theirs; `by` is who, `note` is their reason.
    "returned",
]


class HumanAction(CamelModel):
    kind: HumanActionKind
    by: str
    at: int
    note: str | None = None


class Statement(CamelModel):
    text: str
    locale: Locale


class Case(CamelModel):
    id: str
    scenario_id: ScenarioId
    customer_id: str
    order_id: str
    channel: Channel
    statement: Statement
    opened_at: int
    sla_due_at: int
    investigation_started_at: int
    stage: CaseStage
    verdict: Verdict
    verdict_edited_by: str | None = None
    incident_id: str | None = None
    assignee: str
    aggregator_case_id: str | None = None
    fixed_at: int | None = None
    actions: list[HumanAction]


TimelineKind = Literal[
    "first_report", "grouped", "approved", "sent", "acknowledged", "fixed", "notified", "returned"
]


class TimelineEvent(CamelModel):
    kind: TimelineKind
    at: int
    by: str
    actor: Literal["human", "ai", "system", "agent"]
    count: int | None = None
    confidence: float | None = None


class AutoJoinStop(CamelModel):
    by: str
    at: int


class Incident(CamelModel):
    id: str
    scenario_id: ScenarioId
    case_ids: list[str]
    created_at: int
    timeline: list[TimelineEvent]
    aggregator_case_id: str | None = None
    # A reviewer ended the standing approval: later reports of the same fault still join the
    # incident, but wait for review instead of going to the owner on the earlier approval.
    auto_join_stopped: AutoJoinStop | None = None


# "returned": the aggregator said the fault isn't theirs; Soob's reviewer has the case again.
AggregatorCaseStatus = Literal["new", "acknowledged", "fixing", "fixed", "returned"]


class ThreadMessage(CamelModel):
    id: str
    at: int
    from_: Literal["soob", "aggregator", "agent", "system"] = Field(alias="from")
    kind: Literal["sent", "reminder", "acknowledged", "status", "fix", "returned"] | None = None
    author: str
    body: Localized
    confidence: float | None = None


class AggregatorCase(CamelModel):
    id: str
    aggregator_id: str
    scenario_id: ScenarioId
    source_case_id: str
    incident_id: str | None = None
    customer_count: int
    status: AggregatorCaseStatus
    sent_at: int
    sla_due_at: int
    stopped_at: int | None = None
    reminders_sent: int
    thread: list[ThreadMessage]


McpTool = Literal[
    "notify_new_case",
    "list_open_cases",
    "get_case",
    "get_evidence",
    "update_status",
    "post_fix",
    "reminder",
]


class McpActivity(CamelModel):
    id: str
    at: int
    direction: Literal["in", "out"]
    tool: McpTool
    aggregator_case_id: str | None = None
    summary: Localized


class CustomerNotification(CamelModel):
    id: str
    case_id: str
    customer_id: str
    locale: Locale
    kind: Literal["ack", "fixed"]
    body: str
    at: int


ChatStep = Literal["describe", "phone", "code", "order", "escalated"]
ChatWidget = Literal["phone", "code", "orders", "tracker"]


class ChatMessageInput(CamelModel):
    """A chat message before the engine stamps its id and time."""

    from_: Literal["customer", "l0"] = Field(alias="from")
    text: str | None = None
    text_key: str | None = None
    vars: dict[str, str] | None = None
    widget: ChatWidget | None = None


class ChatMessage(ChatMessageInput):
    id: str
    at: int


class ChatSession(CamelModel):
    step: ChatStep
    messages: list[ChatMessage]
    case_id: str | None = None


class Counters(CamelModel):
    case: int
    incident: int
    aggregator_case: int
    customer: int
    seq: int


class DemoData(CamelModel):
    """Everything the demo knows. Record maps keep insertion order, which the screens rely on."""

    version: Literal[1]
    demo_started_at: int
    customers: dict[str, Customer]
    orders: dict[str, Order]
    cases: dict[str, Case]
    incidents: dict[str, Incident]
    aggregator_cases: dict[str, AggregatorCase]
    mcp_log: list[McpActivity]
    notifications: list[CustomerNotification]
    chat: ChatSession
    agent_auto: bool
    counters: Counters
