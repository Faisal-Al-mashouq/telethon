"""Every change a person can make to the demo, as data: a port of frontend/src/data/commands.ts.

POST /api/commands accepts the same JSON the front end's store dispatches. `tick` is not a
command: only the server's clock calls it.
"""

import re
from typing import Annotated, Literal, assert_never

from pydantic import AfterValidator, Field, TypeAdapter

from app.domain import engine
from app.domain.content import content
from app.domain.types import (
    CamelModel,
    Channel,
    ChatMessageInput,
    ChatStep,
    ChatWidget,
    DemoData,
    Locale,
    Localized,
    OwnerKind,
    ScenarioId,
)
from app.privacy import DOT

# The front end's "Spawn" button sends 20; this leaves room without letting one call flood the demo.
MAX_SPAWN = 50
# The demo refuses a command that would take it past this many cases, until someone resets it.
# A snapshot is about 1.75KB a case, so 500 keeps every stream event under 1MB.
MAX_CASES = 500
# The longest free text a person can send: a note, reason, description, message or complaint.
MAX_TEXT = 2000
# The most chat messages one chatAppend carries. A scripted chat turn sends at most a few.
MAX_CHAT_MESSAGES = 20
# The most messages the chat holds, so snapshots and L0's prompt stay small. Start over to clear it.
MAX_CHAT_TOTAL = 200
# The lines L0 may say through chatAppend: its scripted turns, by key, each with the widget it
# shows and the vars its text takes. Anything L0 says in its own words comes from the server's L0
# route, never from a client, so no one can speak in its voice: not in `text`, not in a var.
L0_SCRIPTED_LINES: dict[str, tuple[ChatWidget | None, frozenset[str]]] = {
    "l0.greeting": (None, frozenset()),
    "l0.askPhone": ("phone", frozenset()),
    "l0.codeSent": ("code", frozenset({"phone"})),
    "l0.verified": (None, frozenset()),
    "l0.foundOne": ("orders", frozenset()),
    "l0.notSure": ("orders", frozenset()),
    "l0.escalatedEn": ("tracker", frozenset()),
    "l0.escalatedAr": ("tracker", frozenset()),
    "l0.noted": (None, frozenset()),
    "l0.fromCall": ("tracker", frozenset()),
}
_SAUDI_MOBILE = re.compile(r"5[0-9]{8}")
# A number as the customer's masked view of the chat shows it: "+966 5• ••• ••31".
_MASKED_MOBILE = re.compile(rf"\+966 5{DOT} {DOT * 3} {DOT * 2}[0-9]{{2}}")


def is_saudi_mobile(text: str) -> bool:
    """True for a Saudi mobile number, as normalizePhone in the chat takes it ("+966 55 214 7731",
    "0552147731", "552147731"), or as the customer's masked view shows it."""
    if _MASKED_MOBILE.fullmatch(text):
        return True
    compact = re.sub(r"[\s()-]", "", text)
    if not re.fullmatch(r"\+?[0-9]+", compact):
        return False
    local = re.sub(r"^0(?=5)", "", re.sub(r"^\+?966", "", compact))
    return _SAUDI_MOBILE.fullmatch(local) is not None


def _is_scripted(m: ChatMessageInput) -> bool:
    """True if `m` is one of L0's scripted lines, with only its own widget and vars."""
    line = L0_SCRIPTED_LINES.get(m.text_key or "")
    if m.text is not None or line is None:
        return False
    widget, var_names = line
    variables = m.vars or {}
    if m.widget not in (None, widget) or not variables.keys() <= var_names:
        return False
    return all(is_saudi_mobile(v) for k, v in variables.items() if k == "phone")


def _not_blank(value: str) -> str:
    if not value.strip():
        raise ValueError("must not be blank")
    return value


Text = Annotated[str, Field(max_length=MAX_TEXT)]
NonBlankText = Annotated[str, Field(max_length=MAX_TEXT), AfterValidator(_not_blank)]


def _bounded_note(note: Localized) -> Localized:
    for text in (note.en, note.ar):
        _not_blank(text)
        if len(text) > MAX_TEXT:
            raise ValueError(f"must be at most {MAX_TEXT} characters")
    return note


# A note in one language, or in both: each non-blank and within MAX_TEXT.
LocalizedNote = Annotated[Localized, AfterValidator(_bounded_note)]
Note = NonBlankText | LocalizedNote


def _aggregator_ops(value: str) -> str:
    """Only an aggregator's ops person posts a fix by hand; its agent posts through MCP."""
    people = content().people
    if value not in {f"{a}-ops" for a in content().aggregators} or value not in people:
        raise ValueError(f"unknown aggregator ops person {value!r}")
    return value


def _known_assignee(value: str) -> str:
    if value not in content().assignees:
        raise ValueError(f"unknown assignee {value!r}")
    return value


def _known_aggregator(value: str | None) -> str | None:
    if value is not None and value not in content().aggregators:
        raise ValueError(f"unknown aggregator {value!r}")
    return value


class TriggerCommand(CamelModel):
    type: Literal["trigger"] = "trigger"
    scenario_id: ScenarioId


class SpawnCommand(CamelModel):
    type: Literal["spawn"] = "spawn"
    count: int = Field(ge=1, le=MAX_SPAWN)
    scenario_id: ScenarioId


class EscalateCommand(CamelModel):
    type: Literal["escalate"] = "escalate"
    order_id: str
    text: NonBlankText
    locale: Locale
    channel: Channel


class ApproveCommand(CamelModel):
    type: Literal["approve"] = "approve"
    case_id: str


class VerdictPatch(CamelModel):
    owner: OwnerKind | None = None
    aggregator_id: Annotated[str | None, AfterValidator(_known_aggregator)] = None
    description: Text | None = None


class EditCommand(CamelModel):
    type: Literal["edit"] = "edit"
    case_id: str
    patch: VerdictPatch


class RejectCommand(CamelModel):
    type: Literal["reject"] = "reject"
    case_id: str
    reason: NonBlankText


class ReassignCommand(CamelModel):
    type: Literal["reassign"] = "reassign"
    case_id: str
    assignee: Annotated[str, AfterValidator(_known_assignee)]


class RevealCommand(CamelModel):
    type: Literal["reveal"] = "reveal"
    case_id: str


class MarkFixedCommand(CamelModel):
    type: Literal["markFixed"] = "markFixed"
    case_id: str


class PostFixCommand(CamelModel):
    type: Literal["postFix"] = "postFix"
    aggregator_case_id: str
    by: Annotated[str, AfterValidator(_aggregator_ops)]
    note: Note


class ReturnCaseCommand(CamelModel):
    type: Literal["returnCase"] = "returnCase"
    aggregator_case_id: str
    by: Annotated[str, AfterValidator(_aggregator_ops)]
    reason: NonBlankText


class StopAutoJoinCommand(CamelModel):
    type: Literal["stopAutoJoin"] = "stopAutoJoin"
    incident_id: str


class SetAgentAutoCommand(CamelModel):
    type: Literal["setAgentAuto"] = "setAgentAuto"
    on: bool


class ChatInput(ChatMessageInput):
    text: Text | None = None


class ChatAppendCommand(CamelModel):
    type: Literal["chatAppend"] = "chatAppend"
    messages: Annotated[list[ChatInput], Field(max_length=MAX_CHAT_MESSAGES)]
    # L0's turn answers one customer message: if the chat has moved past it (another tab, or the
    # server's L0, answered first) the turn is dropped, so L0 never answers twice.
    reply_to: str | None = None
    # The step the chat moves to with this turn, in the same change.
    step: ChatStep | None = None


class ChatStepCommand(CamelModel):
    type: Literal["chatStep"] = "chatStep"
    step: ChatStep


class ChatResetCommand(CamelModel):
    type: Literal["chatReset"] = "chatReset"


class ResetCommand(CamelModel):
    type: Literal["reset"] = "reset"


Command = Annotated[
    TriggerCommand
    | SpawnCommand
    | EscalateCommand
    | ApproveCommand
    | EditCommand
    | RejectCommand
    | ReassignCommand
    | RevealCommand
    | MarkFixedCommand
    | PostFixCommand
    | ReturnCaseCommand
    | StopAutoJoinCommand
    | SetAgentAutoCommand
    | ChatAppendCommand
    | ChatStepCommand
    | ChatResetCommand
    | ResetCommand,
    Field(discriminator="type"),
]

CommandAdapter: TypeAdapter[Command] = TypeAdapter(Command)


def run_command(data: DemoData, cmd: Command, now: int) -> DemoData:
    """Apply one command at `now`. Human actions are taken as the demo's signed-in reviewer."""
    me = content().constants.current_reviewer
    match cmd:
        case TriggerCommand():
            return engine.trigger_scenario(data, cmd.scenario_id, now)
        case SpawnCommand():
            return engine.spawn_customers(data, cmd.count, cmd.scenario_id, now)
        case EscalateCommand():
            return engine.escalate_from_chat(
                data,
                order_id=cmd.order_id,
                text=cmd.text,
                locale=cmd.locale,
                channel=cmd.channel,
                now=now,
            )
        case ApproveCommand():
            return engine.approve(data, cmd.case_id, me, now)
        case EditCommand():
            patch = cmd.patch
            return engine.edit_verdict(
                data,
                cmd.case_id,
                owner=patch.owner,
                aggregator_id=patch.aggregator_id,
                description=patch.description,
                by=me,
                now=now,
            )
        case RejectCommand():
            return engine.reject(data, cmd.case_id, cmd.reason, me, now)
        case ReassignCommand():
            return engine.reassign(data, cmd.case_id, cmd.assignee, me, now)
        case RevealCommand():
            return engine.reveal(data, cmd.case_id, me, now)
        case MarkFixedCommand():
            return engine.mark_fixed(data, cmd.case_id, me, now)
        case PostFixCommand():
            return engine.post_fix(data, cmd.aggregator_case_id, by=cmd.by, note=cmd.note, now=now)
        case ReturnCaseCommand():
            return engine.return_case(
                data, cmd.aggregator_case_id, by=cmd.by, reason=cmd.reason, now=now
            )
        case StopAutoJoinCommand():
            return engine.stop_auto_join(data, cmd.incident_id, me, now)
        case SetAgentAutoCommand():
            if data.agent_auto == cmd.on:
                return data
            return data.model_copy(update={"agent_auto": cmd.on}, deep=True)
        case ChatAppendCommand():
            if cmd.reply_to is not None and not _ends_with(data, cmd.reply_to):
                return data
            after = engine.chat_append(data, cmd.messages, now)
            return engine.chat_set_step(after, cmd.step) if cmd.step else after
        case ChatStepCommand():
            return engine.chat_set_step(data, cmd.step)
        case ChatResetCommand():
            return engine.chat_reset(data)
        case ResetCommand():
            return engine.create_initial_data(now)
        case _:
            assert_never(cmd)


def _ends_with(data: DemoData, message_id: str) -> bool:
    last = data.chat.messages[-1] if data.chat.messages else None
    return last is not None and last.id == message_id


def unknown_reference(data: DemoData, cmd: Command) -> str | None:
    """Names the case, aggregator case or order a command points at that the demo doesn't have.

    The engine ignores such a command and returns the data unchanged; the API answers 404 instead.
    """
    match cmd:
        case (
            ApproveCommand()
            | EditCommand()
            | RejectCommand()
            | ReassignCommand()
            | RevealCommand()
            | MarkFixedCommand()
        ) if cmd.case_id not in data.cases:
            return f"Unknown case {cmd.case_id}"
        case PostFixCommand() | ReturnCaseCommand() if (
            cmd.aggregator_case_id not in data.aggregator_cases
        ):
            return f"Unknown aggregator case {cmd.aggregator_case_id}"
        case StopAutoJoinCommand() if cmd.incident_id not in data.incidents:
            return f"Unknown incident {cmd.incident_id}"
        case EscalateCommand() if cmd.order_id not in data.orders:
            return f"Unknown order {cmd.order_id}"
        case _:
            return None


def invalid_in(data: DemoData, cmd: Command) -> str | None:
    """Explains a command that is well formed but can't apply to this state: the API answers 422.

    An edit that routes a case to "aggregator" must leave it naming one, or the case could never
    be approved. Only an aggregator's own ops person posts a fix on, or returns, its case. The chat
    escalates only the chat customer's own orders. L0 speaks through a client only in its scripted
    lines. These checks are the API's: the engines (and the golden story) don't make them."""
    match cmd:
        case EditCommand(patch=VerdictPatch(owner="aggregator", aggregator_id=None)) if (
            data.cases[cmd.case_id].verdict.aggregator_id is None
        ):
            return f"Case {cmd.case_id} has no aggregator; name one with aggregatorId"
        case PostFixCommand() | ReturnCaseCommand():
            owner = data.aggregator_cases[cmd.aggregator_case_id].aggregator_id
            if cmd.by != f"{owner}-ops":
                return f"Aggregator case {cmd.aggregator_case_id} belongs to {owner}, not {cmd.by}"
            return None
        case EscalateCommand() if (
            data.orders[cmd.order_id].customer_id != content().chat_customer.id
        ):
            return f"Order {cmd.order_id} is not the chat customer's"
        case ChatAppendCommand():
            for m in cmd.messages:
                if m.from_ == "l0" and not _is_scripted(m):
                    return "L0's own words come from the server; a client sends only its script"
            return None
        case _:
            return None


def over_capacity(before: DemoData, after: DemoData) -> str | None:
    """Refuses a command that would take the demo past MAX_CASES cases: the API answers 409."""
    if len(after.cases) > MAX_CASES and len(after.cases) > len(before.cases):
        return f"The demo holds at most {MAX_CASES} cases; reset it to start again"
    if len(after.chat.messages) > MAX_CHAT_TOTAL and len(after.chat.messages) > len(
        before.chat.messages
    ):
        return f"The chat holds at most {MAX_CHAT_TOTAL} messages; start over to begin again"
    return None


_STAGE_PHRASES = {
    "investigating": "still being investigated",
    "review": "awaiting review",
    "with_owner": "already with its owner",
    "fixed": "already fixed",
    "rejected": "rejected",
}


def why_unchanged(data: DemoData, cmd: Command, now: int) -> str | None:
    """Explains why a decision on a case changed nothing, so the API can answer 409 instead of a
    silent 200. Call it only once the engine has returned `data` itself. Toggles, `reveal` and the
    chat commands return None: doing them twice is fine."""
    match cmd:
        case ApproveCommand() | EditCommand() | RejectCommand():
            c = data.cases[cmd.case_id]
            stage = engine.stage_at(c, now)
            if stage != "review":
                return f"Case {c.id} is {_STAGE_PHRASES[stage]}, not awaiting review"
            if c.verdict.owner == "unknown":
                return f"Case {c.id} has no owner to send it to; edit its verdict first"
            return f"Case {c.id} has no aggregator to send it to; edit its verdict first"
        case MarkFixedCommand():
            c = data.cases[cmd.case_id]
            stage = engine.stage_at(c, now)
            if stage != "with_owner":
                return f"Case {c.id} is {_STAGE_PHRASES[stage]}, not with its owner"
            return f"Case {c.id} is with an aggregator, which posts its own fix"
        case PostFixCommand() | ReturnCaseCommand():
            if data.aggregator_cases[cmd.aggregator_case_id].status == "returned":
                return f"Aggregator case {cmd.aggregator_case_id} was returned to Soob"
            return f"Aggregator case {cmd.aggregator_case_id} is already fixed"
        case StopAutoJoinCommand():
            if data.incidents[cmd.incident_id].auto_join_stopped:
                return f"Incident {cmd.incident_id} has already stopped joining reports"
            return f"Incident {cmd.incident_id} has no approval to stop"
        case ReassignCommand():
            return f"Case {cmd.case_id} could not be reassigned"
        case _:
            return None
