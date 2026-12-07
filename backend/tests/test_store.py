import asyncio
import logging
import threading

import anyio
import pytest
from fastapi import FastAPI, Request

from app.domain.commands import ApproveCommand, RevealCommand, TriggerCommand
from app.domain.content import investigation_ms
from app.domain.types import DemoData
from app.store import DemoStore, UnknownReference, get_store, run_ticker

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


@pytest.mark.anyio
async def test_a_subscriber_gets_the_current_snapshot_then_each_change() -> None:
    store = DemoStore(now=FakeClock())

    with store.subscribe() as sub:
        assert await sub.next() is store.snapshot()
        changed = await anyio.to_thread.run_sync(store.run, TriggerCommand(scenario_id=1))
        assert await sub.next() is changed


@pytest.mark.anyio
async def test_a_slow_subscriber_only_gets_the_latest_snapshot() -> None:
    store = DemoStore(now=FakeClock())

    with store.subscribe() as sub:
        for _ in range(3):
            store.run(TriggerCommand(scenario_id=1))
        await asyncio.sleep(0)

        assert await sub.next() is store.snapshot()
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
