from collections.abc import Iterator

import pytest

from app.domain import engine
from app.domain.content import investigation_ms
from app.domain.types import DemoData, Localized, dump
from tests.story import RECORD_KEYS, expected_states, first_difference, load_story

STORY = load_story()
T0: int = STORY["t0"]
SEC = 1000
MIN = 60 * SEC
HOUR = 60 * MIN

# The rawabi SLA is 6 hours; 10,908,000 ms is exactly 50.5% of it.
HALF_PERCENT_AFTER = 10_908_000


def story_states() -> Iterator[DemoData]:
    yield DemoData.model_validate(STORY["initial"])
    for state in expected_states(STORY):
        yield DemoData.model_validate(state)


def ticked(d: DemoData, start: int) -> Iterator[DemoData]:
    """`d` ticked forward from `start`, a few seconds at first and then hours at a time."""
    for offset in [*range(0, 120 * SEC, 5 * SEC), *range(2 * MIN, 48 * HOUR, HOUR)]:
        d = engine.tick(d, start + offset)
        yield d


def with_rawabi_case() -> DemoData:
    """Scenario 2 cases rerouted to rawabi and approved at T0, so AC-1038 is open."""
    d = engine.spawn_customers(engine.create_initial_data(T0), 1, 2, T0)
    case_id = next(reversed(d.cases))
    d = engine.edit_verdict(
        d, case_id, owner="aggregator", aggregator_id="rawabi", by="layla", now=T0
    )
    return engine.approve(d, case_id, "layla", T0)


def test_builds_the_same_initial_data_as_the_typescript() -> None:
    initial = dump(engine.create_initial_data(T0))

    assert first_difference(initial, STORY["initial"]) is None
    for key in RECORD_KEYS:
        assert list(initial[key]) == list(STORY["initial"][key]), key


def test_seeds_the_updates_the_seeded_approvals_and_fixes_already_sent() -> None:
    d = engine.create_initial_data(T0)

    def at(case_id: str, kind: str) -> int:
        case = d.cases[case_id]
        if kind == "fixed":
            assert case.fixed_at is not None
            return case.fixed_at
        return next(a.at for a in case.actions if a.kind == "approved")

    expected = [
        ("CR-24701", "ack"),
        ("CR-24701", "fixed"),
        ("CR-24772", "ack"),
        ("CR-24772", "fixed"),
        ("CR-24790", "ack"),
    ]
    assert [(n.case_id, n.kind, n.at) for n in d.notifications] == [
        (case_id, kind, at(case_id, kind)) for case_id, kind in expected
    ]
    assert len({n.id for n in d.notifications}) == len(expected)
    for n in d.notifications:
        assert n.customer_id == d.cases[n.case_id].customer_id
        assert n.locale == d.customers[n.customer_id].language


def test_tick_never_opens_an_aggregator_case() -> None:
    for state in story_states():
        before = set(state.aggregator_cases)
        start = state.demo_started_at
        for d in ticked(state, start):
            assert set(d.aggregator_cases) == before


def test_notifies_only_customers_whose_case_an_approval_covers() -> None:
    for state in story_states():
        for d in [state, *ticked(state, T0 + 60 * SEC)]:
            for n in d.notifications:
                kinds = {a.kind for a in d.cases[n.case_id].actions}
                assert kinds & {"approved", "covered"}, (n.id, n.case_id)


def test_rounds_a_half_percent_reminder_up_as_javascript_does() -> None:
    d = engine.tick(with_rawabi_case(), T0 + HALF_PERCENT_AFTER)

    reminder = d.aggregator_cases["AC-1038"].thread[-1]
    assert reminder.kind == "reminder"
    assert reminder.body.en == "Automatic reminder: 51% of the response time has passed."


def test_tick_returns_the_same_object_when_nothing_is_due() -> None:
    d = engine.create_initial_data(T0)

    assert engine.tick(d, T0) is d


def test_does_not_change_the_data_it_is_given() -> None:
    d = with_rawabi_case()
    before = dump(d)

    engine.tick(d, T0 + 3 * HOUR)
    engine.trigger_scenario(d, 5, T0)
    engine.post_fix(d, "AC-1038", by="rawabi-ops", note="Done", now=T0)

    assert dump(d) == before


def test_a_spawned_case_is_stored_investigating_but_reads_as_in_review() -> None:
    d = engine.spawn_customers(engine.create_initial_data(T0), 1, 5, T0)
    case = d.cases[next(reversed(d.cases))]

    assert case.stage == "investigating"
    assert engine.stage_at(case, T0) == "review"


def test_a_triggered_case_reaches_review_when_l1_finishes() -> None:
    d = engine.trigger_scenario(engine.create_initial_data(T0), 5, T0)
    case = d.cases[next(reversed(d.cases))]

    assert engine.stage_at(case, T0 + 12 * SEC - 1) == "investigating"
    assert engine.stage_at(case, T0 + 12 * SEC) == "review"


def test_a_case_joining_an_incident_is_notified_only_once_it_is_approved() -> None:
    d = engine.create_initial_data(T0)
    seeded = len(d.notifications)
    d = engine.trigger_scenario(d, 5, T0)
    d = engine.trigger_scenario(d, 5, T0)
    d = engine.tick(d, T0 + 12 * SEC)
    lead_id = next(reversed(d.cases))
    incident_id = d.cases[lead_id].incident_id
    assert incident_id

    d = engine.spawn_customers(d, 1, 5, T0 + 20 * SEC)
    assert len(d.incidents[incident_id].case_ids) == 3
    assert d.notifications[seeded:] == []

    d = engine.approve(d, lead_id, "layla", T0 + 30 * SEC)
    d = engine.spawn_customers(d, 1, 5, T0 + 40 * SEC)
    late = d.cases[next(reversed(d.cases))]

    assert late.incident_id == incident_id
    assert [a.kind for a in late.actions] == ["covered"]
    notified = [n.case_id for n in d.notifications[seeded:]]
    assert sorted(notified) == sorted(d.incidents[incident_id].case_ids)


# ------------------------------------------------------------------ calls from a real MCP agent


def with_rawabi_incident() -> DemoData:
    """Seed incident INC-0409 (three scenario 4 cases) approved at T0, so AC-1038 is new."""
    return engine.approve(engine.create_initial_data(T0), "CR-24818", "layla", T0)


def test_update_status_acknowledges_a_new_case() -> None:
    d = with_rawabi_case()
    after = engine.update_status(d, "AC-1038", "acknowledged", by="rawabi-ops", now=T0 + MIN)

    ac = after.aggregator_cases["AC-1038"]
    assert ac.status == "acknowledged"
    message = ac.thread[-1]
    assert (message.kind, message.from_, message.author, message.at) == (
        "acknowledged",
        "aggregator",
        "rawabi-ops",
        T0 + MIN,
    )
    assert d.aggregator_cases["AC-1038"].status == "new"


def with_nova_case() -> tuple[DemoData, str]:
    """One scenario 5 case approved at T0: a new case for nova, whose agent is connected."""
    d = engine.spawn_customers(engine.create_initial_data(T0), 1, 5, T0)
    d = engine.approve(d, next(reversed(d.cases)), "layla", T0)
    return d, next(reversed(d.aggregator_cases))


def test_update_status_writes_an_agent_status_message_when_an_agent_calls() -> None:
    d, ac_id = with_nova_case()

    after = engine.update_status(d, ac_id, "fixing", by="nova-agent", now=T0 + MIN, confidence=0.9)

    ac = after.aggregator_cases[ac_id]
    assert ac.status == "fixing"
    message = ac.thread[-1]
    assert (message.kind, message.from_, message.confidence) == ("status", "agent", 0.9)


def test_update_status_records_the_acknowledgement_on_the_incident() -> None:
    d = with_rawabi_incident()

    after = engine.update_status(d, "AC-1038", "fixing", by="rawabi-ops", now=T0 + MIN)

    events = [(e.kind, e.by, e.actor) for e in after.incidents["INC-0409"].timeline]
    assert events[-1] == ("acknowledged", "rawabi-ops", "human")
    assert after.aggregator_cases["AC-1038"].status == "fixing"


def test_update_status_only_moves_a_case_forward() -> None:
    d = with_rawabi_case()
    fixing = engine.update_status(d, "AC-1038", "fixing", by="rawabi-ops", now=T0 + MIN)
    fixed = engine.post_fix(fixing, "AC-1038", by="rawabi-ops", note="done", now=T0 + 2 * MIN)

    assert engine.update_status(fixing, "AC-1038", "acknowledged", by="x", now=T0) is fixing
    assert engine.update_status(fixing, "AC-1038", "fixing", by="x", now=T0) is fixing
    assert engine.update_status(fixed, "AC-1038", "fixing", by="x", now=T0) is fixed
    assert engine.update_status(d, "AC-404", "fixing", by="x", now=T0) is d


def test_record_mcp_call_logs_an_incoming_call() -> None:
    d = with_rawabi_case()
    summary = Localized(en="Read case AC-1038", ar="قراءة الحالة AC-1038")

    after = engine.record_mcp_call(d, "get_case", "AC-1038", summary, T0 + MIN)

    assert d.mcp_log == []
    [entry] = after.mcp_log
    assert (entry.tool, entry.direction, entry.aggregator_case_id, entry.at) == (
        "get_case",
        "in",
        "AC-1038",
        T0 + MIN,
    )
    assert entry.summary == summary
    assert entry.id == f"mcp{after.counters.seq}"


def test_record_mcp_call_keeps_only_the_newest_entries() -> None:
    d = with_rawabi_case()
    summary = Localized(en="Listed open cases", ar="عرض الحالات المفتوحة")

    for i in range(250):
        d = engine.record_mcp_call(d, "list_open_cases", None, summary, T0 + i)

    assert len(d.mcp_log) == 200
    assert [e.at for e in d.mcp_log] == [T0 + i for i in range(50, 250)]


def test_customer_status_follows_the_case_in_four_plain_steps() -> None:
    d = engine.trigger_scenario(engine.create_initial_data(T0), 5, T0)
    case = next(reversed(d.cases.values()))
    done = T0 + investigation_ms(5)

    assert engine.customer_status(case, T0 + 2 * SEC) == "received"
    assert engine.customer_status(case, T0 + 3 * SEC) == "diagnosing"
    assert engine.customer_status(case, done) == "diagnosing"
    d = engine.approve(engine.tick(d, done), case.id, "layla", done)
    case = d.cases[case.id]
    assert engine.customer_status(case, done) == "with_provider"
    ac_id = case.aggregator_case_id
    assert ac_id is not None
    d = engine.post_fix(d, ac_id, by="nova-ops", note="done", now=done + MIN)
    assert engine.customer_status(d.cases[case.id], done + MIN) == "fixed"


# ---------------------------------------------------------------- no-ops keep the same object


def escalated() -> DemoData:
    return engine.escalate_from_chat(
        engine.create_initial_data(T0),
        order_id="ORD-77812",
        text="My eSIM won't activate",
        locale="en",
        channel="chat",
        now=T0,
    )


def test_setting_the_chat_step_it_is_already_on_changes_nothing() -> None:
    d = engine.create_initial_data(T0)

    assert engine.chat_set_step(d, d.chat.step) is d
    assert engine.chat_set_step(d, "phone") is not d


def test_resetting_a_chat_that_has_not_started_changes_nothing() -> None:
    d = engine.create_initial_data(T0)

    assert engine.chat_reset(d) is d
    assert engine.chat_reset(escalated()) is not d


def test_escalating_a_chat_that_is_already_escalated_changes_nothing() -> None:
    d = escalated()

    again = engine.escalate_from_chat(
        d, order_id="ORD-77812", text="Again", locale="ar", channel="voice", now=T0 + 1
    )

    assert again is d


@pytest.mark.parametrize(
    ("order_id", "scenario_id"),
    [("ORD-77812", 5), ("ORD-77544", 1), ("ORD-76102", 3)],
)
def test_the_chat_opens_the_fault_the_picked_order_points_to(
    order_id: str, scenario_id: int
) -> None:
    # The eSIM is Nova's eSIM fault; the top-up that never arrived is Soob's payment fault; the
    # add-on that never applied is the bundle fault. None of them may open as Nova's eSIM fault.
    d = engine.escalate_from_chat(
        engine.create_initial_data(T0),
        order_id=order_id,
        text="It isn't working",
        locale="en",
        channel="chat",
        now=T0,
    )

    assert d.chat.case_id is not None
    assert d.cases[d.chat.case_id].scenario_id == scenario_id


def test_each_seeded_case_in_one_incident_has_its_own_words() -> None:
    d = engine.create_initial_data(T0)
    texts = [c.statement.text for c in d.cases.values() if c.incident_id == "INC-0409"]
    assert len(texts) == 3 and len(set(texts)) == 3
