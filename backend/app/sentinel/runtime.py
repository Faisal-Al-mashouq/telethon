"""`SentinelRuntime`: the thread-safe wrapper around the engine (DESIGN.md §1.1, §3.7).

Mirrors app/store.py: one `threading.Lock` serialises the ticks (run in a worker thread) and the
routes (FastAPI's threadpool); every change is a new revision, pushed to the streams with
`loop.call_soon_threadsafe` while still under the lock, so every stream sees changes in order.

Construction does no work. The seeded population is built on the first read, stream, inject or
reset; until then `tick()` is a no-op, so an app that never shows Sentinel never generates it.

A stream holds the latest snapshot only (a slow reader skips to the newest) plus the newest 100
discrete notices, which are for toasts and animation only.
"""

import asyncio
import logging
import threading
from collections import deque
from collections.abc import AsyncGenerator, Awaitable, Callable, Iterable
from contextlib import asynccontextmanager
from typing import Annotated, NamedTuple

import anyio
from fastapi import Depends, Request

from app.sentinel.engine import IngestResult, SentinelEngine
from app.sentinel.generator import SEED
from app.sentinel.metrics import assumptions
from app.sentinel.models import (
    NOTICE_NAMES,
    DefectId,
    Incident,
    IncidentDetail,
    InjectResponse,
    MetricsResponse,
    Notice,
    Playbook,
    PreCase,
    PreCaseStatus,
    RuleId,
    SentinelEvent,
    SentinelSnapshot,
)
from app.store import Clock, wall_clock_ms

logger = logging.getLogger(__name__)

FAST_LOOP_S = 0.5
NOTICE_QUEUE = 100
DEFAULT_COST_PER_CONTACT_SAR = 11.0


class Frame(NamedTuple):
    """One SSE event: its name, the revision it belongs to, and its JSON."""

    event: str
    revision: int
    data: str


class SentinelSubscription:
    """One stream's view: the latest snapshot and the queued notices. `None` from `next` means the
    runtime closed."""

    def __init__(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop
        self._snapshot: Frame | None = None
        self._notices: deque[Frame] = deque(maxlen=NOTICE_QUEUE)
        self._closed = False
        self._wake = asyncio.Event()
        # Set by the stream on its way out, without the runtime's lock; pruned on the next change.
        self.left = False

    def _put(self, snapshot: Frame | None, notices: tuple[Frame, ...], closed: bool) -> None:
        if snapshot is not None:
            self._snapshot = snapshot
        self._notices.extend(notices)
        self._closed = self._closed or closed
        self._wake.set()

    def push(
        self, snapshot: Frame | None, notices: Iterable[Frame] = (), *, closed: bool = False
    ) -> bool:
        """From any thread. False if the subscriber's loop is gone."""
        try:
            self._loop.call_soon_threadsafe(self._put, snapshot, tuple(notices), closed)
        except RuntimeError:
            return False
        return True

    async def next(self) -> list[Frame] | None:
        """The snapshot first (the truth), then the notices of that change."""
        while True:
            if self._closed:
                return None
            if self._snapshot is not None or self._notices:
                frames = [self._snapshot] if self._snapshot is not None else []
                frames += self._notices
                self._snapshot = None
                self._notices.clear()
                return frames
            self._wake.clear()
            await self._wake.wait()


class SentinelRuntime:
    def __init__(
        self,
        now: Clock = wall_clock_ms,
        *,
        cost_per_contact_sar: float = DEFAULT_COST_PER_CONTACT_SAR,
        background: bool = True,
        seed: int = SEED,
    ) -> None:
        self._now = now
        self.cost_per_contact_sar = cost_per_contact_sar
        self.engine = SentinelEngine(seed, background=background)
        self._lock = threading.Lock()
        self._revision = 1
        self._subscribers: set[SentinelSubscription] = set()
        self._closed = False
        self._frame: Frame | None = None

    # Plumbing ---------------------------------------------------------------------------------

    @property
    def revision(self) -> int:
        with self._lock:
            return self._revision

    @property
    def subscriber_count(self) -> int:
        with self._lock:
            return sum(1 for sub in self._subscribers if not sub.left)

    def _ready(self) -> int:
        """Builds the seeded world on first use. Returns now. Call under the lock."""
        now = self._now()
        if not self.engine.ready:
            self.engine.reset(now)
        return now

    def prepare(self) -> None:
        """Builds the world now (slow the first time), so a stream's connect doesn't."""
        with self._lock:
            self._ready()

    def _snapshot(self, now: int) -> SentinelSnapshot:
        return self.engine.snapshot(now, self._revision, self.cost_per_contact_sar)

    def _snapshot_frame(self, now: int) -> Frame:
        if self._frame is None or self._frame.revision != self._revision:
            data = self._snapshot(now).model_dump_json(by_alias=True, exclude_none=True)
            self._frame = Frame("snapshot", self._revision, data)
        return self._frame

    def _changed(self, now: int, notices: Iterable[Notice] = ()) -> None:
        """A new revision, pushed to every stream. Call under the lock."""
        self._revision += 1
        if not self._subscribers:
            return
        frame = self._snapshot_frame(now)
        extra = [
            Frame(
                NOTICE_NAMES[type(n)],
                self._revision,
                n.model_dump_json(by_alias=True, exclude_none=True),
            )
            for n in notices
        ]
        gone = [sub for sub in self._subscribers if sub.left or not sub.push(frame, extra)]
        self._subscribers.difference_update(gone)

    def _attach(self, sub: SentinelSubscription) -> None:
        """Queues the current snapshot and starts pushing to `sub`. Takes the lock, which a reset
        or an inject can hold for most of a second: call it from a worker thread."""
        with self._lock:
            self._subscribers.difference_update([s for s in self._subscribers if s.left])
            if self._closed:
                sub.push(None, closed=True)
            else:
                sub.push(self._snapshot_frame(self._ready()))
                self._subscribers.add(sub)

    @asynccontextmanager
    async def subscribe(self) -> AsyncGenerator[SentinelSubscription]:
        """Follow the runtime from the running event loop. The first item is the current
        snapshot. Never takes the lock on the loop: joining runs in a worker thread, and leaving
        only flags the subscription."""
        sub = SentinelSubscription(asyncio.get_running_loop())
        try:
            await anyio.to_thread.run_sync(self._attach, sub)
            yield sub
        finally:
            sub.left = True

    def close(self) -> None:
        """Ends every stream and refuses new ones. Called on shutdown."""
        with self._lock:
            self._closed = True
            for sub in self._subscribers:
                sub.push(None, closed=True)
            self._subscribers.clear()

    # The loop ---------------------------------------------------------------------------------

    def tick(self) -> bool:
        """One fast tick at the server's time. A no-op until the world exists."""
        with self._lock:
            if not self.engine.ready:
                return False
            now = self._now()
            result = self.engine.tick(now)
            if result.changed:
                self._changed(now, result.notices)
            return result.changed

    # Reads ------------------------------------------------------------------------------------

    def state(self) -> SentinelSnapshot:
        with self._lock:
            return self._snapshot(self._ready())

    def metrics(self) -> MetricsResponse:
        with self._lock:
            self._ready()
            return MetricsResponse(
                metrics=self.engine.metrics(self.cost_per_contact_sar),
                counters=self.engine.counters(),
                assumptions=assumptions(self.cost_per_contact_sar),
            )

    def incidents(self) -> list[Incident]:
        with self._lock:
            self._ready()
            return self.engine.incident_models()

    def incident(self, incident_id: str) -> IncidentDetail:
        with self._lock:
            self._ready()
            return self.engine.incident_detail(incident_id)

    def precases(
        self,
        *,
        status: PreCaseStatus | None = None,
        incident_id: str | None = None,
        rule_id: RuleId | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> tuple[list[PreCase], int]:
        """Newest first, filtered, one page; plus the filtered total."""
        with self._lock:
            self._ready()
            items = [
                pc
                for pc in reversed(self.engine.precases.values())
                if (status is None or pc.status == status)
                and (incident_id is None or pc.incident_id == incident_id)
                and (rule_id is None or pc.rule_id == rule_id)
            ]
            page = [pc.model_copy(deep=True) for pc in items[offset : offset + limit]]
            return page, len(items)

    def precase(self, precase_id: str) -> PreCase:
        with self._lock:
            self._ready()
            return self.engine.precase(precase_id).model_copy(deep=True)

    def playbooks(self) -> list[Playbook]:
        with self._lock:
            self._ready()
            return self.engine.remediator.playbook_models()

    # Commands ---------------------------------------------------------------------------------

    def ingest(self, events: list[SentinelEvent]) -> IngestResult:
        with self._lock:
            now = self._ready()
            result = self.engine.ingest(events, now)
            if result.accepted:
                self._changed(now)
            return result

    def inject(self, defect: DefectId) -> InjectResponse:
        """Raises AlreadyInjected on a second inject of the same defect since the reset."""
        with self._lock:
            now = self._ready()
            response = self.engine.inject(defect, now)
            self._changed(now)
            return response

    def reset(self) -> SentinelSnapshot:
        """A fresh seeded world, every playbook enabled; the revision keeps counting."""
        with self._lock:
            now = self._now()
            self.engine.reset(now)
            self._changed(now)
            return self._snapshot(now)

    def approve(self, incident_id: str, by: str) -> Incident:
        with self._lock:
            now = self._ready()
            incident = self.engine.approve(incident_id, by, now)
            self._changed(now)
            return incident

    def set_playbook(self, playbook_id: str, enabled: bool) -> Playbook:
        with self._lock:
            now = self._ready()
            playbook, changed, notices = self.engine.set_playbook(playbook_id, enabled, now)
            if changed:
                self._changed(now, notices)
            return playbook

    def remediate(self, precase_id: str, by: str) -> PreCase:
        with self._lock:
            now = self._ready()
            pc = self.engine.remediate(precase_id, by, now)
            self._changed(now)
            return pc.model_copy(deep=True)

    def verify(self, precase_id: str) -> PreCase:
        with self._lock:
            now = self._ready()
            pc, notices = self.engine.verify(precase_id, now)
            self._changed(now, notices)
            return pc.model_copy(deep=True)

    def reject(self, precase_id: str) -> PreCase:
        with self._lock:
            now = self._ready()
            pc = self.engine.reject(precase_id, now)
            self._changed(now)
            return pc.model_copy(deep=True)


async def run_sentinel_loop(
    runtime: SentinelRuntime,
    interval: float,
    *,
    sleep: Callable[[float], Awaitable[None]] = anyio.sleep,
) -> None:
    """Ticks Sentinel every `interval` seconds until cancelled. A failing tick is logged and the
    next one still runs."""
    while True:
        await sleep(interval)
        try:
            await anyio.to_thread.run_sync(runtime.tick)
        except Exception:
            logger.exception("sentinel tick failed")


def get_sentinel(request: Request) -> SentinelRuntime:
    """The app's Sentinel runtime, set by `create_app`."""
    return request.app.state.sentinel


SentinelDep = Annotated[SentinelRuntime, Depends(get_sentinel)]
