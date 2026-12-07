"""Every change a person can make to the demo, as data: a port of frontend/src/data/commands.ts.

POST /api/commands accepts the same JSON the front end's store dispatches. `tick` is not a
command: only the server's clock calls it.
"""

from typing import Annotated, Literal, assert_never

from pydantic import AfterValidator, Field, TypeAdapter

from app.domain import engine
from app.domain.content import content
from app.domain.types import (
    CamelModel,
    Channel,
    ChatMessageInput,
    ChatStep,
    DemoData,
    Locale,
    Localized,
    OwnerKind,
    ScenarioId,
)

# The front end's "Spawn" button sends 20; this leaves room without letting one call flood the demo.
MAX_SPAWN = 50


def _not_blank(value: str) -> str:
    if not value.strip():
        raise ValueError("must not be blank")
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
    text: str
    locale: Locale
    channel: Channel


class ApproveCommand(CamelModel):
    type: Literal["approve"] = "approve"
    case_id: str


class VerdictPatch(CamelModel):
    owner: OwnerKind | None = None
    aggregator_id: Annotated[str | None, AfterValidator(_known_aggregator)] = None
    description: str | None = None


class EditCommand(CamelModel):
    type: Literal["edit"] = "edit"
    case_id: str
    patch: VerdictPatch


class RejectCommand(CamelModel):
    type: Literal["reject"] = "reject"
    case_id: str
    reason: Annotated[str, AfterValidator(_not_blank)]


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
    by: str
    note: str | Localized


class SetAgentAutoCommand(CamelModel):
    type: Literal["setAgentAuto"] = "setAgentAuto"
    on: bool


class ChatAppendCommand(CamelModel):
    type: Literal["chatAppend"] = "chatAppend"
    messages: list[ChatMessageInput]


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
        case SetAgentAutoCommand():
            if data.agent_auto == cmd.on:
                return data
            return data.model_copy(update={"agent_auto": cmd.on}, deep=True)
        case ChatAppendCommand():
            return engine.chat_append(data, cmd.messages, now)
        case ChatStepCommand():
            return engine.chat_set_step(data, cmd.step)
        case ChatResetCommand():
            return engine.chat_reset(data)
        case ResetCommand():
            return engine.create_initial_data(now)
        case _:
            assert_never(cmd)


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
        case PostFixCommand() if cmd.aggregator_case_id not in data.aggregator_cases:
            return f"Unknown aggregator case {cmd.aggregator_case_id}"
        case EscalateCommand() if cmd.order_id not in data.orders:
            return f"Unknown order {cmd.order_id}"
        case _:
            return None
