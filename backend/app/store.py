"""The demo's live state: one `DemoData` shared by every request, the ticker and the SSE streams.

Routes are plain `def`s, so they run in FastAPI's threadpool; the ticker and the streams run on the
event loop. A `threading.Lock` serialises every change. Each change is pushed to the streams with
`loop.call_soon_threadsafe`, still under the lock, so every stream sees changes in order.

The engine returns the very same object when nothing changed, so identity tells the store whether
to broadcast. Every broadcast is a new `revision`: 1 for the state the store starts from, then one
more per change. A revision is always read together with its data, under the lock, so a response
or stream event never pairs a snapshot with another state's number.
"""

import asyncio
import logging
import threading
import time
from collections.abc import Awaitable, Callable, Generator
from contextlib import contextmanager
from typing import Annotated, NamedTuple

import anyio
from fastapi import Depends, Request

from app.domain import engine
from app.domain.commands import (
    Command,
    invalid_in,
    over_capacity,
    run_command,
    unknown_reference,
    why_unchanged,
)
from app.domain.types import DemoData

logger = logging.getLogger(__name__)

Clock = Callable[[], int]
# A caller's extra rule for one command: the reason it can't apply to this state, or None.
Guard = Callable[[DemoData], str | None]


def wall_clock_ms() -> int:
    return time.time_ns() // 1_000_000


class Versioned(NamedTuple):
    """A state and its revision, read together."""

    data: DemoData
    revision: int


class UnknownReference(LookupError):
    """A command names a case, aggregator case or order the demo doesn't have."""


class InvalidCommand(ValueError):
    """A command is well formed but can't apply to the state as it is."""


class CommandConflict(Exception):
    """A decision the state has moved past, or one that would take the demo past its limits."""


class DemoFull(CommandConflict):
    """A command would take the demo past MAX_CASES: only a reset makes room."""


class Subscription:
    """One stream's view of the store. It holds at most one state: a slow reader skips straight
    to the latest one instead of queueing every change. `None` means the store closed."""

    def __init__(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop
        self._queue: asyncio.Queue[Versioned | None] = asyncio.Queue(maxsize=1)

    def _put_latest(self, item: Versioned | None) -> None:
        if self._queue.full():
            self._queue.get_nowait()
        self._queue.put_nowait(item)

    def push(self, item: Versioned | None) -> bool:
        """Hands `item` to the subscriber's loop from any thread. False if that loop is gone."""
        try:
            self._loop.call_soon_threadsafe(self._put_latest, item)
        except RuntimeError:
            return False
        return True

    async def next(self) -> Versioned | None:
        return await self._queue.get()


class DemoStore:
    def __init__(
        self,
        now: Clock = wall_clock_ms,
        data: DemoData | None = None,
        revision: int = 1,
        on_change: Callable[[Versioned], None] | None = None,
    ) -> None:
        if revision < 1:
            raise ValueError("revision must be 1 or more")
        self._now = now
        self._lock = threading.Lock()
        self._data = data if data is not None else engine.create_initial_data(now())
        self._revision = revision
        self._on_change = on_change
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

    def current(self) -> Versioned:
        """The current state and its revision."""
        with self._lock:
            return Versioned(self._data, self._revision)

    def read[R](self, fn: Callable[[DemoData, int], R]) -> R:
        """`fn(data, now)` against a consistent state, changing nothing."""
        with self._lock:
            return fn(self._data, self._now())

    def update[R](self, fn: Callable[[DemoData, int], tuple[DemoData, R]]) -> R:
        """Runs `fn(data, now)`, keeps the data it returns and broadcasts it if it is a new object.
        If `fn` raises, nothing changes."""
        return self._update(fn)[0]

    def _update[R](self, fn: Callable[[DemoData, int], tuple[DemoData, R]]) -> tuple[R, Versioned]:
        with self._lock:
            before = self._data
            after, result = fn(before, self._now())
            if after is not before:
                self._data = after
                self._revision += 1
                state = Versioned(after, self._revision)
                self._publish(state)
                if self._on_change is not None:
                    self._on_change(state)
            return result, Versioned(self._data, self._revision)

    def execute(self, cmd: Command, guard: Guard | None = None) -> Versioned:
        """Applies a person's command as the demo's reviewer, at the server's time. Returns the
        state it leaves, with its revision (unchanged when the command changed nothing).
        `guard(data)` is the caller's own rule: a reason refuses the command as invalid. It runs
        under the lock, against the very state the command would apply to."""

        def step(d: DemoData, now: int) -> tuple[DemoData, None]:
            if missing := unknown_reference(d, cmd):
                raise UnknownReference(missing)
            if invalid := invalid_in(d, cmd) or (guard(d) if guard else None):
                raise InvalidCommand(invalid)
            after = run_command(d, cmd, now)
            if after is d and (unchanged := why_unchanged(d, cmd, now)):
                raise CommandConflict(unchanged)
            if full := over_capacity(d, after):
                raise DemoFull(full)
            return after, None

        return self._update(step)[1]

    def run(self, cmd: Command) -> DemoData:
        """`execute`, without the revision."""
        return self.execute(cmd).data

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
            sub.push(None if self._closed else Versioned(self._data, self._revision))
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

    def _publish(self, state: Versioned) -> None:
        gone = [sub for sub in self._subscribers if not sub.push(state)]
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
