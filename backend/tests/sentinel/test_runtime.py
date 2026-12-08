import asyncio
import json
import logging
import threading
from types import TracebackType

import anyio
import pytest

from app.sentinel.runtime import (
    NOTICE_QUEUE,
    Frame,
    SentinelRuntime,
    SentinelSubscription,
    run_sentinel_loop,
)
from tests.sentinel.conftest import FakeClock


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture
def runtime(clock: FakeClock) -> SentinelRuntime:
    return SentinelRuntime(now=clock, background=False)


def test_construction_is_free_and_tick_is_a_no_op_until_first_use(
    runtime: SentinelRuntime,
) -> None:
    assert not runtime.engine.ready
    assert runtime.tick() is False
    assert runtime.revision == 1
    assert not runtime.engine.ready


def test_the_first_read_builds_the_world_without_a_new_revision(runtime: SentinelRuntime) -> None:
    snapshot = runtime.state()
    assert runtime.engine.ready
    assert (snapshot.revision, snapshot.live.subscribers) == (1, 12_000)


def test_commands_and_changing_ticks_each_add_one_revision(
    runtime: SentinelRuntime, clock: FakeClock
) -> None:
    runtime.inject("payment")
    assert runtime.revision == 2
    clock.advance(500)
    assert runtime.tick() is True
    assert runtime.revision == 3
    assert runtime.state().revision == 3


def test_reset_keeps_counting_and_turns_every_playbook_back_on(runtime: SentinelRuntime) -> None:
    runtime.set_playbook("PB-01", False)
    revision = runtime.revision
    snapshot = runtime.reset()
    assert snapshot.revision == revision + 1
    assert all(p.enabled for p in snapshot.playbooks)


def test_the_cost_assumption_defaults_to_the_business_case(clock: FakeClock) -> None:
    assert SentinelRuntime(now=clock, background=False).cost_per_contact_sar == 11.0


def test_the_cost_assumption_reaches_the_metrics(clock: FakeClock) -> None:
    runtime = SentinelRuntime(now=clock, background=False, cost_per_contact_sar=40.0)
    assert runtime.metrics().assumptions.cost_per_contact_sar == 40.0


def test_precase_pages_are_copies(runtime: SentinelRuntime, clock: FakeClock) -> None:
    runtime.inject("payment")
    clock.advance(500)
    runtime.tick()
    items, total = runtime.precases(limit=5)
    assert total == 37 and len(items) == 5
    items[0].status = "false_positive"
    assert runtime.precase(items[0].id).status != "false_positive"


@pytest.mark.anyio
async def test_a_stream_gets_the_snapshot_then_the_change_and_its_notices(
    runtime: SentinelRuntime, clock: FakeClock
) -> None:
    async with runtime.subscribe() as sub:
        first = await sub.next()
        assert first is not None
        assert [(f.event, f.revision) for f in first] == [("snapshot", 1)]
        runtime.inject("payment")
        clock.advance(500)
        runtime.tick()
        await asyncio.sleep(0)
        frames = await sub.next()
        assert frames is not None
        # A slow reader skips to the latest snapshot; the notices of each change are kept.
        assert [f.event for f in frames] == ["snapshot", "incident.opened", "precase.opened"]
        assert {f.revision for f in frames} == {3}
        assert json.loads(frames[1].data)["blastRadius"] == 37
        assert "type" not in json.loads(frames[1].data)


@pytest.mark.anyio
async def test_closing_ends_every_stream_and_refuses_new_ones(runtime: SentinelRuntime) -> None:
    async with runtime.subscribe() as sub:
        await sub.next()
        runtime.close()
        assert await sub.next() is None
    async with runtime.subscribe() as late:
        assert await late.next() is None
    assert runtime.subscriber_count == 0


class SpyLock:
    """A lock that records which threads took it."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.threads: list[int] = []

    def __enter__(self) -> None:
        self.threads.append(threading.get_ident())
        self._lock.acquire()

    def __exit__(
        self, kind: type[BaseException] | None, exc: BaseException | None, tb: TracebackType | None
    ) -> None:
        self._lock.release()


@pytest.mark.anyio
async def test_joining_and_leaving_a_stream_never_takes_the_lock_on_the_event_loop(
    runtime: SentinelRuntime, monkeypatch: pytest.MonkeyPatch
) -> None:
    runtime.prepare()
    spy = SpyLock()
    monkeypatch.setattr(runtime, "_lock", spy)
    loop_thread = threading.get_ident()
    async with runtime.subscribe() as sub:
        first = await sub.next()
        assert first is not None and first[0].event == "snapshot"
    taken = list(spy.threads)
    assert taken, "the first snapshot is built under the lock"
    assert loop_thread not in taken
    assert runtime.subscriber_count == 0


@pytest.mark.anyio
async def test_a_left_stream_is_dropped_on_the_next_change(
    runtime: SentinelRuntime, clock: FakeClock
) -> None:
    async with runtime.subscribe() as stays:
        async with runtime.subscribe():
            pass
        assert runtime.subscriber_count == 1
        runtime.inject("payment")
        clock.advance(500)
        runtime.tick()
        await asyncio.sleep(0)
        assert await stays.next() is not None
        assert runtime._subscribers == {stays}


@pytest.mark.anyio
async def test_notices_are_bounded_per_subscriber() -> None:
    sub = SentinelSubscription(asyncio.get_running_loop())
    notices = [Frame("case.verified", n, "{}") for n in range(NOTICE_QUEUE + 20)]
    sub.push(Frame("snapshot", 9, "{}"), notices)
    await asyncio.sleep(0)
    frames = await sub.next()
    assert frames is not None
    assert len(frames) == 1 + NOTICE_QUEUE
    assert frames[1].revision == 20  # the oldest were dropped


@pytest.mark.anyio
async def test_the_loop_ticks_and_survives_a_failing_tick(
    runtime: SentinelRuntime, caplog: pytest.LogCaptureFixture
) -> None:
    calls = 0

    def tick() -> bool:
        nonlocal calls
        calls += 1
        if calls == 1:
            raise RuntimeError("boom")
        return False

    runtime.tick = tick
    sleeps = 0

    async def sleep(_: float) -> None:
        nonlocal sleeps
        sleeps += 1
        if sleeps > 3:
            raise anyio.get_cancelled_exc_class()
        await anyio.lowlevel.checkpoint()

    with caplog.at_level(logging.ERROR), pytest.raises(anyio.get_cancelled_exc_class()):
        await run_sentinel_loop(runtime, 0.5, sleep=sleep)
    assert calls == 3
    assert "sentinel tick failed" in caplog.text
