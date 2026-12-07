from collections.abc import Iterator

from app.domain import engine
from app.domain.types import DemoData, dump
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
    d = engine.trigger_scenario(d, 5, T0)
    d = engine.trigger_scenario(d, 5, T0)
    d = engine.tick(d, T0 + 12 * SEC)
    lead_id = next(reversed(d.cases))
    incident_id = d.cases[lead_id].incident_id
    assert incident_id

    d = engine.spawn_customers(d, 1, 5, T0 + 20 * SEC)
    assert len(d.incidents[incident_id].case_ids) == 3
    assert d.notifications == []

    d = engine.approve(d, lead_id, "layla", T0 + 30 * SEC)
    d = engine.spawn_customers(d, 1, 5, T0 + 40 * SEC)
    late = d.cases[next(reversed(d.cases))]

    assert late.incident_id == incident_id
    assert [a.kind for a in late.actions] == ["covered"]
    notified = [n.case_id for n in d.notifications]
    assert sorted(notified) == sorted(d.incidents[incident_id].case_ids)
