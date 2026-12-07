"""The demo's live state: one `DemoData` shared by every request, the ticker and the SSE streams.

Routes are plain `def`s, so they run in FastAPI's threadpool; the ticker and the streams run on the
event loop. A `threading.Lock` serialises every change. Each change is pushed to the streams with
`loop.call_soon_threadsafe`, still under the lock, so every stream sees changes in order.

The engine returns the very same object when nothing changed, so identity tells the store whether
to broadcast.
"""

import asyncio
import logging
import threading
import time
from collections.abc import Awaitable, Callable, Generator
from contextlib import contextmanager
from typing import Annotated

import anyio
from fastapi import Depends, Request

from app.domain import engine
from app.domain.commands import Command, run_command, unknown_reference
from app.domain.types import DemoData

logger = logging.getLogger(__name__)

Clock = Callable[[], int]


def wall_clock_ms() -> int:
    return time.time_ns() // 1_000_000


class UnknownReference(LookupError):
    """A command names a case, aggregator case or order the demo doesn't have."""


class Subscription:
    """One stream's view of the store. It holds at most one snapshot: a slow reader skips straight
    to the latest one instead of queueing every change. `None` means the store closed."""

    def __init__(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop
        self._queue: asyncio.Queue[DemoData | None] = asyncio.Queue(maxsize=1)

    def _put_latest(self, item: DemoData | None) -> None:
        if self._queue.full():
            self._queue.get_nowait()
        self._queue.put_nowait(item)

    def push(self, item: DemoData | None) -> bool:
        """Hands `item` to the subscriber's loop from any thread. False if that loop is gone."""
        try:
            self._loop.call_soon_threadsafe(self._put_latest, item)
        except RuntimeError:
            return False
        return True

    async def next(self) -> DemoData | None:
        return await self._queue.get()


class DemoStore:
    def __init__(self, now: Clock = wall_clock_ms, data: DemoData | None = None) -> None:
        self._now = now
        self._lock = threading.Lock()
        self._data = data if data is not None else engine.create_initial_data(now())
        self._subscribers: set[Subscription] = set()
        self._closed = False

    @property
    def subscriber_count(self) -> int:
        with self._lock:
            return len(self._subscribers)

    def snapshot(self) -> DemoData:
        """The current state. Never mutate it: every change goes through `update`."""
        with self._lock:
            return self._data

    def read[R](self, fn: Callable[[DemoData, int], R]) -> R:
        """`fn(data, now)` against a consistent state, changing nothing."""
        with self._lock:
            return fn(self._data, self._now())

    def update[R](self, fn: Callable[[DemoData, int], tuple[DemoData, R]]) -> R:
        """Runs `fn(data, now)`, keeps the data it returns and broadcasts it if it is a new object.
        If `fn` raises, nothing changes."""
        with self._lock:
            before = self._data
            after, result = fn(before, self._now())
            if after is not before:
                self._data = after
                self._publish(after)
            return result

    def run(self, cmd: Command) -> DemoData:
        """Applies a person's command as the demo's reviewer, at the server's time."""

        def step(d: DemoData, now: int) -> tuple[DemoData, DemoData]:
            missing = unknown_reference(d, cmd)
            if missing:
                raise UnknownReference(missing)
            after = run_command(d, cmd, now)
            return after, after

        return self.update(step)

    def tick(self) -> bool:
        """Advances the demo to now. True if anything changed."""

        def step(d: DemoData, now: int) -> tuple[DemoData, bool]:
            after = engine.tick(d, now)
            return after, after is not d

        return self.update(step)

    @contextmanager
    def subscribe(self) -> Generator[Subscription]:
        """Follow the store from the running event loop. The first item is the current state."""
        sub = Subscription(asyncio.get_running_loop())
        with self._lock:
            sub.push(None if self._closed else self._data)
            if not self._closed:
                self._subscribers.add(sub)
        try:
            yield sub
        finally:
            with self._lock:
                self._subscribers.discard(sub)

    def close(self) -> None:
        """Ends every stream and refuses new ones. Called on shutdown."""
        with self._lock:
            self._closed = True
            for sub in self._subscribers:
                sub.push(None)
            self._subscribers.clear()

    def _publish(self, data: DemoData) -> None:
        gone = [sub for sub in self._subscribers if not sub.push(data)]
        self._subscribers.difference_update(gone)


async def run_ticker(
    store: DemoStore, interval: float, *, sleep: Callable[[float], Awaitable[None]] = anyio.sleep
) -> None:
    """Ticks the store every `interval` seconds until cancelled. A failing tick is logged and the
    next one still runs."""
    while True:
        await sleep(interval)
        try:
            await anyio.to_thread.run_sync(store.tick)
        except Exception:
            logger.exception("tick failed")


def get_store(request: Request) -> DemoStore:
    """The app's store, set by `create_app`."""
    return request.app.state.store


StoreDep = Annotated[DemoStore, Depends(get_store)]
