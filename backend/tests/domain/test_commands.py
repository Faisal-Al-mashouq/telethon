from functools import cache

import pytest
from pydantic import ValidationError

from app.domain import engine
from app.domain.commands import (
    ApproveCommand,
    Command,
    CommandAdapter,
    PostFixCommand,
    RejectCommand,
    RevealCommand,
    SetAgentAutoCommand,
    run_command,
    unknown_reference,
)
from app.domain.types import DemoData, Localized, dump
from tests.story import RECORD_KEYS, Json, expected_states, first_difference, load_story

STORY = load_story()
T0: int = STORY["t0"]
NOW = T0 + 30_000


# ------------------------------------------------------------------ golden parity


@cache
def replay() -> tuple[list[dict[str, Json]], str | None]:
    """Python's state after each story step, replayed from the story's initial state.

    Each step starts from Python's own previous state, never from the golden one. Returns the
    states reached and, if a step raised, where.
    """
    data = DemoData.model_validate(STORY["initial"])
    states: list[dict[str, Json]] = []
    for i, step in enumerate(STORY["steps"]):
        now = T0 + step["at"]
        try:
            if step.get("tick"):
                data = engine.tick(data, now)
            else:
                data = run_command(data, CommandAdapter.validate_python(step["command"]), now)
        except Exception as error:  # reported by the step's own test
            return states, f"step {i} raised {error!r}"
        states.append(dump(data))
    return states, None


EXPECTED = expected_states(STORY)


def test_the_story_has_every_step() -> None:
    assert len(STORY["steps"]) == 55


@pytest.mark.parametrize("i", range(len(EXPECTED)))
def test_story_step_matches_the_typescript_engine(i: int) -> None:
    states, failure = replay()
    assert i < len(states), failure
    step = STORY["steps"][i]
    label = f"step {i} at +{step['at']} ms: {step.get('command') or 'tick'}"

    difference = first_difference(states[i], EXPECTED[i])

    assert difference is None, f"{label}\n{difference}"
    for key in RECORD_KEYS:
        assert list(states[i][key]) == list(EXPECTED[i][key]), f"{label}: {key} order"


# ------------------------------------------------------------------ dispatch


def base() -> DemoData:
    """Seed data plus a finished Scenario 5 pair, for approve and friends to act on."""
    return engine.spawn_customers(engine.create_initial_data(T0), 2, 5, T0)


def test_runs_each_command_through_its_engine_function() -> None:
    d = base()
    me = "layla"

    pairs: list[tuple[Json, DemoData]] = [
        ({"type": "trigger", "scenarioId": 2}, engine.trigger_scenario(d, 2, NOW)),
        ({"type": "spawn", "count": 3, "scenarioId": 4}, engine.spawn_customers(d, 3, 4, NOW)),
        ({"type": "approve", "caseId": "CR-24831"}, engine.approve(d, "CR-24831", me, NOW)),
        (
            {"type": "reject", "caseId": "CR-24811", "reason": "Duplicate"},
            engine.reject(d, "CR-24811", "Duplicate", me, NOW),
        ),
        (
            {"type": "reassign", "caseId": "CR-24811", "assignee": "majed"},
            engine.reassign(d, "CR-24811", "majed", me, NOW),
        ),
        ({"type": "markFixed", "caseId": "CR-24790"}, engine.mark_fixed(d, "CR-24790", me, NOW)),
        ({"type": "chatStep", "step": "phone"}, engine.chat_set_step(d, "phone")),
        ({"type": "chatReset"}, engine.chat_reset(d)),
        ({"type": "reset"}, engine.create_initial_data(NOW)),
    ]

    for raw, expected in pairs:
        assert dump(run_command(d, CommandAdapter.validate_python(raw), NOW)) == dump(expected), raw


def test_acts_as_the_current_reviewer() -> None:
    d = run_command(base(), RevealCommand(case_id="CR-24811"), NOW)

    assert dump(d.cases["CR-24811"].actions[-1]) == {"kind": "revealed", "by": "layla", "at": NOW}


def test_switches_the_aggregator_agents_off_and_on() -> None:
    d = base()

    off = run_command(d, SetAgentAutoCommand(on=False), NOW)

    assert off.agent_auto is False
    assert off is not d
    assert d.agent_auto is True
    assert dump(run_command(off, SetAgentAutoCommand(on=True), NOW)) == dump(d)


def test_returns_the_same_object_when_nothing_changes() -> None:
    d = base()

    assert run_command(d, SetAgentAutoCommand(on=True), NOW) is d
    assert run_command(d, ApproveCommand(case_id="CR-missing"), NOW) is d


def test_post_fix_accepts_a_plain_or_localized_note() -> None:
    plain = run_command(
        base(), PostFixCommand(aggregator_case_id="AC-1036", by="sahab-ops", note="Done"), NOW
    )
    localized = run_command(
        base(),
        PostFixCommand(
            aggregator_case_id="AC-1036", by="sahab-ops", note=Localized(en="Done", ar="تم")
        ),
        NOW,
    )

    assert dump(plain.aggregator_cases["AC-1036"].thread[-1].body) == {"en": "Done", "ar": "Done"}
    assert dump(localized.aggregator_cases["AC-1036"].thread[-1].body) == {"en": "Done", "ar": "تم"}


# ------------------------------------------------------------------ validation


def test_parses_every_command_type_from_its_wire_form() -> None:
    wire: list[Json] = [
        {"type": "trigger", "scenarioId": 5},
        {"type": "spawn", "count": 20, "scenarioId": 5},
        {
            "type": "escalate",
            "orderId": "ORD-77812",
            "text": "My eSIM won't activate",
            "locale": "en",
            "channel": "chat",
        },
        {"type": "approve", "caseId": "CR-1"},
        {
            "type": "edit",
            "caseId": "CR-1",
            "patch": {"owner": "aggregator", "aggregatorId": "nova"},
        },
        {"type": "reject", "caseId": "CR-1", "reason": "Duplicate"},
        {"type": "reassign", "caseId": "CR-1", "assignee": "majed"},
        {"type": "reveal", "caseId": "CR-1"},
        {"type": "markFixed", "caseId": "CR-1"},
        {
            "type": "postFix",
            "aggregatorCaseId": "AC-1",
            "by": "nova-ops",
            "note": {"en": "a", "ar": "b"},
        },
        {"type": "setAgentAuto", "on": False},
        {
            "type": "chatAppend",
            "messages": [{"from": "l0", "textKey": "l0.askPhone", "widget": "phone"}],
        },
        {"type": "chatStep", "step": "code"},
        {"type": "chatReset"},
        {"type": "reset"},
    ]

    for raw in wire:
        cmd: Command = CommandAdapter.validate_python(raw)
        assert CommandAdapter.dump_python(cmd, mode="json", exclude_none=True) == raw


@pytest.mark.parametrize(
    "raw",
    [
        {"type": "launch"},
        {"type": "trigger", "scenarioId": 8},
        {"type": "trigger", "scenarioId": "5"},
        {"type": "spawn", "count": 0, "scenarioId": 5},
        {"type": "spawn", "count": 51, "scenarioId": 5},
        {"type": "reject", "caseId": "CR-1", "reason": "   "},
        {"type": "reassign", "caseId": "CR-1", "assignee": "nobody"},
        {"type": "edit", "caseId": "CR-1", "patch": {"owner": "martians"}},
        {"type": "edit", "caseId": "CR-1", "patch": {"aggregatorId": "nobody"}},
        {"type": "escalate", "orderId": "ORD-1", "text": "x", "locale": "fr", "channel": "chat"},
        {"type": "chatStep", "step": "teleport"},
        {"type": "approve", "caseId": "CR-1", "by": "someone-else"},
        {"type": "postFix", "aggregatorCaseId": "AC-1", "by": "mallory", "note": "x"},
        {"type": "postFix", "aggregatorCaseId": "AC-1", "by": "nova-agent", "note": "x"},
        {"type": "postFix", "aggregatorCaseId": "AC-1", "by": "nova-ops", "note": "x" * 2001},
        {
            "type": "postFix",
            "aggregatorCaseId": "AC-1",
            "by": "nova-ops",
            "note": {"en": "x" * 2001, "ar": "b"},
        },
        {"type": "escalate", "orderId": "ORD-1", "text": "  ", "locale": "en", "channel": "chat"},
        {
            "type": "escalate",
            "orderId": "ORD-1",
            "text": "x" * 2001,
            "locale": "en",
            "channel": "chat",
        },
        {"type": "reject", "caseId": "CR-1", "reason": "x" * 2001},
        {"type": "edit", "caseId": "CR-1", "patch": {"description": "x" * 2001}},
        {"type": "chatAppend", "messages": [{"from": "customer", "text": "x" * 2001}]},
        {"type": "chatAppend", "messages": [{"from": "customer", "text": "hi"}] * 21},
    ],
)
def test_rejects_invalid_commands(raw: Json) -> None:
    with pytest.raises(ValidationError):
        CommandAdapter.validate_python(raw)


def test_keeps_the_reject_reason_as_written() -> None:
    cmd = CommandAdapter.validate_python({"type": "reject", "caseId": "CR-1", "reason": " Dup "})

    assert isinstance(cmd, RejectCommand)
    assert cmd.reason == " Dup "


@pytest.mark.parametrize(
    ("raw", "detail"),
    [
        ({"type": "approve", "caseId": "CR-missing"}, "Unknown case CR-missing"),
        ({"type": "edit", "caseId": "CR-missing", "patch": {}}, "Unknown case CR-missing"),
        ({"type": "reject", "caseId": "CR-missing", "reason": "x"}, "Unknown case CR-missing"),
        (
            {"type": "reassign", "caseId": "CR-missing", "assignee": "majed"},
            "Unknown case CR-missing",
        ),
        ({"type": "reveal", "caseId": "CR-missing"}, "Unknown case CR-missing"),
        ({"type": "markFixed", "caseId": "CR-missing"}, "Unknown case CR-missing"),
        (
            {"type": "postFix", "aggregatorCaseId": "AC-missing", "by": "nova-ops", "note": "x"},
            "Unknown aggregator case AC-missing",
        ),
        (
            {
                "type": "escalate",
                "orderId": "ORD-missing",
                "text": "x",
                "locale": "en",
                "channel": "chat",
            },
            "Unknown order ORD-missing",
        ),
    ],
)
def test_names_an_id_the_demo_does_not_have(raw: Json, detail: str) -> None:
    assert unknown_reference(base(), CommandAdapter.validate_python(raw)) == detail


@pytest.mark.parametrize(
    "raw",
    [
        {"type": "approve", "caseId": "CR-24811"},
        {"type": "postFix", "aggregatorCaseId": "AC-1036", "by": "sahab-ops", "note": "x"},
        {
            "type": "escalate",
            "orderId": "ORD-77812",
            "text": "x",
            "locale": "en",
            "channel": "chat",
        },
        {"type": "trigger", "scenarioId": 1},
        {"type": "reset"},
    ],
)
def test_finds_nothing_unknown_in_a_command_whose_ids_exist(raw: Json) -> None:
    assert unknown_reference(base(), CommandAdapter.validate_python(raw)) is None
