"""L1's investigations, one per case, kept in memory beside the demo state (never inside it, so the
engine and its TS parity don't change). A run starts the first time the console asks for it.

While the case is still investigating, the run works in the background on the engine's clock:
each tool call waits for its slot, so the calls land over the same seconds as the engine's steps
and the verdict is ready when the engine's is. A case already past investigating (a seeded one, or
one the reviewer opened late) is replayed at once by the rigged L1, which spends no model tokens.
`restart` runs L1 again on request, with the model when there is one.
"""

import asyncio
import logging
import time
from dataclasses import dataclass

import anyio

from app.domain import engine
from app.domain.types import DemoData
from app.l0.llm import Complete
from app.l1.agent import CaseFacts, Investigation, L1Settings, case_facts, investigate
from app.store import DemoStore

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class _Started:
    # The case's investigation start: a reset demo reuses case IDs, so this tells runs apart.
    started_at: int
    inv: Investigation


@dataclass(frozen=True)
class _CaseNow:
    facts: CaseFacts
    started_at: int
    investigating: bool


class InvestigationRuns:
    def __init__(
        self,
        store: DemoStore,
        complete: Complete | None,
        model_name: str | None,
        *,
        pacing: bool = True,
        poll_seconds: float = 0.2,
        max_model_runs: int = 2,
    ) -> None:
        self._store = store
        self._complete = complete
        self._model_name = model_name
        self.pacing = pacing
        self._poll = poll_seconds
        self._max_model_runs = max_model_runs
        self._model_runs = 0
        self._runs: dict[str, _Started] = {}
        self._tasks: dict[str, asyncio.Task[None]] = {}

    def get(self, case_id: str) -> Investigation | None:
        started = self._runs.get(case_id)
        return started.inv if started else None

    def _case(self, case_id: str) -> _CaseNow | None:
        def read(d: DemoData, now: int) -> _CaseNow | None:
            facts = case_facts(d, case_id)
            if facts is None:
                return None
            case = d.cases[case_id]
            return _CaseNow(
                facts, case.investigation_started_at, engine.stage_at(case, now) == "investigating"
            )

        return self._store.read(read)

    def _elapsed(self, started_at: int) -> int:
        return self._store.read(lambda _, now: now) - started_at

    async def ensure(self, case_id: str) -> Investigation | None:
        """The case's investigation, started if it hasn't been. None for an unknown case."""
        case = self._case(case_id)
        if case is None:
            return None
        started = self._runs.get(case_id)
        if started is not None and started.started_at == case.started_at:
            return started.inv
        return await self._start(case, L1Settings(), use_model=case.investigating)

    async def restart(self, case_id: str, settings: L1Settings) -> Investigation | None:
        """Runs L1 on the case again, with the model when there is one."""
        case = self._case(case_id)
        if case is None:
            return None
        return await self._start(case, settings, use_model=True)

    async def _start(
        self, case: _CaseNow, settings: L1Settings, *, use_model: bool
    ) -> Investigation:
        case_id = case.facts.case_id
        if old := self._tasks.pop(case_id, None):
            old.cancel()
        inv = Investigation(
            case_id=case_id,
            scenario_id=case.facts.scenario_id,
            mode="rigged",
            status="running",
            calls=[],
        )
        self._runs[case_id] = _Started(case.started_at, inv)
        if self.pacing and case.investigating:
            task = asyncio.create_task(self._run(case, settings, inv, use_model))
            self._tasks[case_id] = task
            task.add_done_callback(lambda t: self._forget(case_id, t))
        else:
            await self._run(case, settings, inv, use_model)
        return inv

    def _forget(self, case_id: str, task: asyncio.Task[None]) -> None:
        if self._tasks.get(case_id) is task:
            del self._tasks[case_id]

    async def _run(
        self, case: _CaseNow, settings: L1Settings, inv: Investigation, use_model: bool
    ) -> None:
        complete = self._complete if use_model else None
        busy = complete is not None and self._model_runs >= self._max_model_runs
        if busy:
            complete = None
            inv.fallback = f"model busy: {self._max_model_runs} investigations already using it"
        paced = self.pacing and case.investigating

        async def pace(at_ms: int) -> None:
            while paced and self._elapsed(case.started_at) < at_ms:
                await anyio.sleep(self._poll)

        start = time.monotonic()

        def clock() -> int:
            if paced:
                return self._elapsed(case.started_at)
            return round((time.monotonic() - start) * 1000)

        if complete is not None:
            self._model_runs += 1
        try:
            await investigate(
                case.facts,
                complete,
                settings,
                model_name=self._model_name,
                pace=pace,
                clock=clock,
                investigation=inv,
            )
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("L1 investigation of %s crashed", case.facts.case_id)
            inv.status = "done"
        finally:
            if complete is not None:
                self._model_runs -= 1

    async def aclose(self) -> None:
        """Stops every background run. Called on shutdown."""
        tasks = list(self._tasks.values())
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self._tasks.clear()
