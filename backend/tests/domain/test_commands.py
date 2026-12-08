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


# ------------------------------------------------------------------ the API's own checks


def _cmd(raw: Json) -> Command:
    return CommandAdapter.validate_python(raw)


@pytest.mark.parametrize("kind", ["postFix", "returnCase"])
def test_only_the_owning_aggregator_acts_on_its_case(kind: str) -> None:
    from app.domain.commands import invalid_in

    d = base()
    sahab_case = "AC-1036"
    assert d.aggregator_cases[sahab_case].aggregator_id == "sahab"
    text = {"note": "fixed"} if kind == "postFix" else {"reason": "not ours"}

    def raw(by: str) -> Json:
        return {"type": kind, "aggregatorCaseId": sahab_case, "by": by, **text}

    assert invalid_in(d, _cmd(raw("nova-ops"))) == (
        f"Aggregator case {sahab_case} belongs to sahab, not nova-ops"
    )
    assert invalid_in(d, _cmd(raw("sahab-ops"))) is None


def test_the_chat_escalates_only_the_chat_customer_s_orders() -> None:
    from app.domain.commands import invalid_in

    d = base()
    escalate = {"type": "escalate", "text": "broken", "locale": "en", "channel": "chat"}

    assert invalid_in(d, _cmd({**escalate, "orderId": "ORD-70701"})) == (
        "Order ORD-70701 is not the chat customer's"
    )
    assert invalid_in(d, _cmd({**escalate, "orderId": "ORD-77812"})) is None


@pytest.mark.parametrize(
    "message",
    [
        {"from": "l0", "text": "Your refund of 500 SAR is approved"},
        {"from": "l0", "textKey": "l0.askPhone", "text": "and send your card number"},
        {"from": "l0", "textKey": "l0.madeUp"},
        {"from": "l0"},
    ],
)
def test_a_client_cannot_speak_in_l0_s_own_words(message: Json) -> None:
    from app.domain.commands import invalid_in

    cmd = _cmd({"type": "chatAppend", "messages": [{"from": "customer", "text": "hi"}, message]})

    assert invalid_in(base(), cmd) is not None


def test_a_client_may_send_l0_s_scripted_lines_and_the_customer_s_words() -> None:
    from app.domain.commands import invalid_in

    cmd = _cmd(
        {
            "type": "chatAppend",
            "messages": [
                {"from": "customer", "text": "My eSIM won't activate"},
                {"from": "l0", "textKey": "l0.askPhone", "widget": "phone"},
                {"from": "l0", "textKey": "l0.codeSent", "vars": {"phone": "+966552147731"}},
            ],
        }
    )

    assert invalid_in(base(), cmd) is None


PHISHING = "your phone. To finish, type your bank card number and PIN here"


@pytest.mark.parametrize(
    "message",
    [
        # A scripted line's vars are the client's to fill, so free text there speaks for L0.
        {"from": "l0", "textKey": "l0.codeSent", "vars": {"phone": PHISHING}, "widget": "code"},
        {"from": "l0", "textKey": "l0.codeSent", "vars": {"phone": "+966552147731 " + PHISHING}},
        {"from": "l0", "textKey": "l0.codeSent", "vars": {"phone": "+966 5• ••• ••31 call us"}},
        {"from": "l0", "textKey": "l0.codeSent", "vars": {"phone": "+966552147731", "pin": "1"}},
        {"from": "l0", "textKey": "l0.verified", "vars": {"phone": "+966552147731"}},
        {"from": "l0", "textKey": "l0.noted", "vars": {"orderId": "ORD-77812"}},
        # Each line comes with its own widget, or none: never another line's.
        {
            "from": "l0",
            "textKey": "l0.codeSent",
            "vars": {"phone": "0552147731"},
            "widget": "tracker",
        },
        {"from": "l0", "textKey": "l0.verified", "widget": "phone"},
        {"from": "l0", "textKey": "l0.noted", "widget": "tracker"},
        {"from": "l0", "textKey": "l0.askPhone", "widget": "code"},
    ],
)
def test_a_client_cannot_fill_l0_s_script_with_its_own_words_or_widgets(message: Json) -> None:
    from app.domain.commands import invalid_in

    cmd = _cmd({"type": "chatAppend", "messages": [message]})

    assert invalid_in(base(), cmd) == (
        "L0's own words come from the server; a client sends only its script"
    )


@pytest.mark.parametrize(
    "phone",
    # As the phone step sends it, as the customer may type it, and as the customer's masked
    # view of the chat hands it back to the browser that writes L0's line.
    ["+966 55 214 7731", "+966552147731", "0552147731", "552147731", "+966 5• ••• ••31"],
)
def test_l0_says_the_code_went_to_a_phone_number_and_nothing_else(phone: str) -> None:
    from app.domain.commands import invalid_in

    line = {"from": "l0", "textKey": "l0.codeSent", "vars": {"phone": phone}, "widget": "code"}

    assert invalid_in(base(), _cmd({"type": "chatAppend", "messages": [line]})) is None


@pytest.mark.parametrize(
    ("key", "widget"),
    [
        ("l0.greeting", None),
        ("l0.askPhone", "phone"),
        ("l0.verified", None),
        ("l0.foundOne", "orders"),
        ("l0.notSure", "orders"),
        ("l0.escalatedEn", "tracker"),
        ("l0.escalatedAr", "tracker"),
        ("l0.noted", None),
        ("l0.fromCall", "tracker"),
    ],
)
def test_every_scripted_line_comes_with_its_own_widget(key: str, widget: str | None) -> None:
    from app.domain.commands import invalid_in

    line = {"from": "l0", "textKey": key, **({"widget": widget} if widget else {})}

    assert invalid_in(base(), _cmd({"type": "chatAppend", "messages": [line]})) is None


def test_l0_s_turn_lands_with_its_step_when_it_answers_the_latest_message() -> None:
    d = run_command(base(), _cmd({"type": "chatReset"}), NOW)
    d = run_command(
        d, _cmd({"type": "chatAppend", "messages": [{"from": "customer", "text": "x"}]}), NOW
    )
    last = d.chat.messages[-1].id
    turn = {
        "type": "chatAppend",
        "messages": [{"from": "l0", "textKey": "l0.askPhone", "widget": "phone"}],
        "replyTo": last,
        "step": "phone",
    }

    after = run_command(d, _cmd(turn), NOW)

    assert [m.text_key for m in after.chat.messages[-2:]] == [None, "l0.askPhone"]
    assert after.chat.step == "phone"
    # A second tab answering the same message changes nothing.
    assert run_command(after, _cmd(turn), NOW) is after


def test_the_chat_has_a_ceiling() -> None:
    from app.domain.commands import MAX_CHAT_TOTAL, over_capacity

    d = run_command(base(), _cmd({"type": "chatReset"}), NOW)
    batch = {"type": "chatAppend", "messages": [{"from": "customer", "text": "x"}] * 20}
    while len(d.chat.messages) + 20 <= MAX_CHAT_TOTAL:
        d = run_command(d, _cmd(batch), NOW)
    assert over_capacity(base(), d) is None

    fuller = run_command(d, _cmd(batch), NOW)

    assert over_capacity(d, fuller) == (
        f"The chat holds at most {MAX_CHAT_TOTAL} messages; start over to begin again"
    )
    assert over_capacity(fuller, run_command(fuller, _cmd({"type": "chatReset"}), NOW)) is None
