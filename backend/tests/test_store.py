import asyncio
import logging
import threading

import anyio
import pytest
from fastapi import FastAPI, Request

from app.domain.commands import (
    MAX_CASES,
    ApproveCommand,
    ChatResetCommand,
    ChatStepCommand,
    EditCommand,
    ResetCommand,
    RevealCommand,
    SetAgentAutoCommand,
    SpawnCommand,
    TriggerCommand,
    VerdictPatch,
)
from app.domain.content import investigation_ms
from app.domain.types import DemoData
from app.store import (
    CommandConflict,
    DemoFull,
    DemoStore,
    InvalidCommand,
    UnknownReference,
    Versioned,
    get_store,
    run_ticker,
)

T0 = 1_760_000_000_000


class FakeClock:
    def __init__(self, t: int = T0) -> None:
        self.t = t

    def __call__(self) -> int:
        return self.t


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


def test_starts_from_the_initial_demo_at_the_clock_time() -> None:
    store = DemoStore(now=FakeClock())

    assert store.snapshot().demo_started_at == T0
    assert "CR-24811" in store.snapshot().cases


def test_run_applies_a_command_as_the_reviewer_at_the_clock_time() -> None:
    clock = FakeClock()
    store = DemoStore(now=clock)
    clock.t = T0 + 5_000

    after = store.run(RevealCommand(case_id="CR-24811"))

    action = after.cases["CR-24811"].actions[-1]
    assert (action.kind, action.by, action.at) == ("revealed", "layla", T0 + 5_000)
    assert store.snapshot() is after


def test_run_refuses_an_unknown_id_and_changes_nothing() -> None:
    store = DemoStore(now=FakeClock())
    before = store.snapshot()

    with pytest.raises(UnknownReference, match="Unknown case CR-missing"):
        store.run(ApproveCommand(case_id="CR-missing"))

    assert store.snapshot() is before


def test_a_decision_the_case_has_moved_past_is_a_conflict() -> None:
    store = DemoStore(now=FakeClock())
    first = store.execute(ApproveCommand(case_id="CR-24814"))

    with pytest.raises(CommandConflict, match="already with its owner"):
        store.execute(ApproveCommand(case_id="CR-24814"))

    assert store.current() == first


def test_an_edit_that_leaves_an_aggregator_case_unrouted_is_invalid() -> None:
    store = DemoStore(now=FakeClock())
    before = store.snapshot()

    with pytest.raises(InvalidCommand, match="CR-24811 has no aggregator"):
        store.execute(EditCommand(case_id="CR-24811", patch=VerdictPatch(owner="aggregator")))

    assert store.snapshot() is before


def test_a_guard_refuses_a_command_against_the_state_it_would_apply_to() -> None:
    """The caller's own rule, checked under the store's lock, so no change can slip in between."""
    store = DemoStore(now=FakeClock())
    before = store.snapshot()
    seen: list[DemoData] = []

    def needs_order_step(d: DemoData) -> str | None:
        seen.append(d)
        return None if d.chat.step == "order" else "Not at the order step"

    with pytest.raises(InvalidCommand, match="Not at the order step"):
        store.execute(ChatResetCommand(), guard=needs_order_step)

    assert store.snapshot() is before
    assert seen == [before]
    store.execute(ChatStepCommand(step="order"))
    store.execute(ChatResetCommand(), guard=needs_order_step)
    assert store.snapshot().chat.step == "describe"


def test_the_demo_refuses_cases_past_its_ceiling_until_a_reset() -> None:
    store = DemoStore(now=FakeClock())
    while len(store.snapshot().cases) + 50 <= MAX_CASES:
        store.execute(SpawnCommand(count=50, scenario_id=1))
    full = store.current()

    with pytest.raises(DemoFull, match=f"at most {MAX_CASES} cases"):
        store.execute(SpawnCommand(count=50, scenario_id=1))

    assert store.current() == full
    store.execute(ResetCommand())
    assert len(store.snapshot().cases) < MAX_CASES


def test_tick_reports_whether_anything_changed() -> None:
    clock = FakeClock()
    store = DemoStore(now=clock)
    store.run(TriggerCommand(scenario_id=5))

    assert store.tick() is False
    clock.t = T0 + investigation_ms(5)
    assert store.tick() is True
    assert store.tick() is False


def test_update_keeps_the_data_when_the_step_returns_it_unchanged() -> None:
    store = DemoStore(now=FakeClock())
    before = store.snapshot()

    assert store.update(lambda d, now: (d, now)) == T0
    assert store.snapshot() is before
    assert store.read(lambda d, now: (d is before, now)) == (True, T0)


def test_an_error_inside_an_update_leaves_the_data_alone() -> None:
    store = DemoStore(now=FakeClock())
    before = store.snapshot()

    def step(d: DemoData, now: int) -> tuple[DemoData, None]:
        raise RuntimeError("boom")

    with pytest.raises(RuntimeError):
        store.update(step)
    assert store.snapshot() is before


def test_the_initial_state_is_revision_1() -> None:
    store = DemoStore(now=FakeClock())

    assert store.current() == Versioned(store.snapshot(), 1)
    assert store.current().data is store.snapshot()


def test_each_change_bumps_the_revision_by_one_and_no_change_keeps_it() -> None:
    clock = FakeClock()
    store = DemoStore(now=clock)

    assert store.execute(TriggerCommand(scenario_id=5)) == Versioned(store.snapshot(), 2)
    assert store.tick() is False
    assert store.execute(SetAgentAutoCommand(on=True)).revision == 2  # already on: no change
    assert store.execute(SetAgentAutoCommand(on=False)).revision == 3
    clock.t = T0 + investigation_ms(5)
    assert store.tick() is True
    assert store.current().revision == 4


def test_a_failed_change_keeps_the_revision() -> None:
    store = DemoStore(now=FakeClock())

    with pytest.raises(UnknownReference):
        store.execute(ApproveCommand(case_id="CR-missing"))

    assert store.current().revision == 1


def test_reset_is_a_change_like_any_other() -> None:
    store = DemoStore(now=FakeClock())
    store.run(TriggerCommand(scenario_id=1))

    assert store.execute(ResetCommand()).revision == 3


def test_a_store_can_start_from_saved_data_and_revision() -> None:
    saved = DemoStore(now=FakeClock())
    saved.run(TriggerCommand(scenario_id=1))

    store = DemoStore(now=FakeClock(), data=saved.snapshot(), revision=7)

    assert store.current() == Versioned(saved.snapshot(), 7)
    assert store.execute(TriggerCommand(scenario_id=1)).revision == 8


def test_a_revision_must_be_positive() -> None:
    with pytest.raises(ValueError, match="revision"):
        DemoStore(now=FakeClock(), revision=0)


def test_every_change_is_handed_to_the_change_hook_in_order() -> None:
    seen: list[Versioned] = []
    store = DemoStore(now=FakeClock(), on_change=seen.append)

    store.run(TriggerCommand(scenario_id=1))
    store.update(lambda d, now: (d, None))
    store.run(ResetCommand())

    assert [s.revision for s in seen] == [2, 3]
    assert seen[-1] == store.current()


def test_concurrent_commands_all_land() -> None:
    store = DemoStore(now=FakeClock())
    before = store.snapshot().counters.case

    threads = [
        threading.Thread(target=store.run, args=(TriggerCommand(scenario_id=1),)) for _ in range(20)
    ]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert store.snapshot().counters.case == before + 20
    assert store.current().revision == 21


@pytest.mark.anyio
async def test_a_subscriber_gets_the_current_snapshot_then_each_change() -> None:
    store = DemoStore(now=FakeClock())

    with store.subscribe() as sub:
        assert await sub.next() == Versioned(store.snapshot(), 1)
        changed = await anyio.to_thread.run_sync(store.run, TriggerCommand(scenario_id=1))
        assert await sub.next() == Versioned(changed, 2)


@pytest.mark.anyio
async def test_a_slow_subscriber_only_gets_the_latest_snapshot() -> None:
    store = DemoStore(now=FakeClock())

    with store.subscribe() as sub:
        for _ in range(3):
            store.run(TriggerCommand(scenario_id=1))
        await asyncio.sleep(0)

        assert await sub.next() == store.current() == Versioned(store.snapshot(), 4)
        with pytest.raises(TimeoutError):
            await asyncio.wait_for(sub.next(), 0.05)


@pytest.mark.anyio
async def test_nothing_is_sent_when_nothing_changed() -> None:
    store = DemoStore(now=FakeClock())

    with store.subscribe() as sub:
        await sub.next()
        assert store.tick() is False
        store.update(lambda d, now: (d, None))

        with pytest.raises(TimeoutError):
            await asyncio.wait_for(sub.next(), 0.05)


@pytest.mark.anyio
async def test_leaving_a_subscription_unsubscribes() -> None:
    store = DemoStore(now=FakeClock())

    with store.subscribe():
        assert store.subscriber_count == 1
    assert store.subscriber_count == 0


@pytest.mark.anyio
async def test_close_ends_every_subscription() -> None:
    store = DemoStore(now=FakeClock())

    with store.subscribe() as sub:
        await sub.next()
        store.close()
        assert await sub.next() is None
    with store.subscribe() as late:
        assert await late.next() is None


class Stop(Exception):
    pass


@pytest.mark.anyio
async def test_the_ticker_ticks_after_each_interval() -> None:
    clock = FakeClock()
    store = DemoStore(now=clock)
    store.run(TriggerCommand(scenario_id=5))
    slept: list[float] = []

    async def sleep(seconds: float) -> None:
        if len(slept) == 2:
            raise Stop
        slept.append(seconds)
        clock.t += investigation_ms(5)

    with pytest.raises(Stop):
        await run_ticker(store, 0.5, sleep=sleep)

    assert slept == [0.5, 0.5]
    assert all(c.stage != "investigating" for c in store.snapshot().cases.values())


@pytest.mark.anyio
async def test_the_ticker_survives_a_failing_tick(caplog: pytest.LogCaptureFixture) -> None:
    calls: list[int] = []

    class Flaky(DemoStore):
        def tick(self) -> bool:
            calls.append(1)
            if len(calls) == 1:
                raise RuntimeError("boom")
            return False

    async def sleep(seconds: float) -> None:
        if len(calls) == 2:
            raise Stop

    with caplog.at_level(logging.ERROR), pytest.raises(Stop):
        await run_ticker(Flaky(now=FakeClock()), 1.0, sleep=sleep)

    assert len(calls) == 2
    assert "tick failed" in caplog.text


def test_a_route_reads_the_apps_store() -> None:
    app = FastAPI()
    app.state.store = DemoStore(now=FakeClock())

    assert get_store(Request({"type": "http", "app": app})) is app.state.store
