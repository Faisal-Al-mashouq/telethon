import json
from typing import Any

import anyio
import pytest
from pydantic import TypeAdapter

from app.domain.commands import Command
from app.l1.agent import L1Settings, slots
from app.l1.runs import InvestigationRuns
from app.l1.seed import l1_seed
from app.store import DemoStore
from tests.routes.conftest import FakeClock

pytestmark = pytest.mark.anyio

ORDER = "ORD-77812"
SEC = 1000


COMMAND: TypeAdapter[Command] = TypeAdapter(Command)


def command(store: DemoStore, cmd: dict[str, Any]) -> None:
    store.run(COMMAND.validate_python(cmd))


def escalate(store: DemoStore) -> str:
    command(
        store,
        {
            "type": "escalate",
            "orderId": ORDER,
            "text": "My eSIM won't download",
            "locale": "en",
            "channel": "chat",
        },
    )
    case_id = store.snapshot().chat.case_id
    assert case_id
    return case_id


class Model:
    """A model that traces the order, then blames Nova with `confidence`."""

    def __init__(self, confidence: float = 0.9) -> None:
        self.confidence = confidence
        self.calls = 0

    async def __call__(self, messages: list[dict[str, str]]) -> str:
        self.calls += 1
        if self.calls % 2:
            return json.dumps({"tool": "logfire.query_traces", "args": {"order": ORDER}})
        verdict = {
            "owner": "aggregator",
            "aggregatorId": "nova",
            "confidence": self.confidence,
            "summary": "Nova's SM-DP+ is failing.",
            "evidence": ["trace:4f9c2e7a1b0d8e63"],
        }
        return json.dumps({"verdict": verdict})


async def test_an_unknown_case_has_no_investigation() -> None:
    runs = InvestigationRuns(DemoStore(now=FakeClock()), None, None, pacing=False)
    assert await runs.ensure("CR-0") is None
    assert runs.get("CR-0") is None


async def test_ensure_runs_l1_once_and_keeps_the_result() -> None:
    store = DemoStore(now=FakeClock())
    case_id = escalate(store)
    model = Model()
    runs = InvestigationRuns(store, model, "test-model", pacing=False)
    inv = await runs.ensure(case_id)
    assert inv is not None
    assert inv.status == "done"
    assert inv.mode == "model"
    assert await runs.ensure(case_id) is inv
    assert runs.get(case_id) is inv
    assert model.calls == 2


async def test_a_case_already_past_investigating_is_replayed_without_the_model() -> None:
    clock = FakeClock()
    store = DemoStore(now=clock)
    case_id = escalate(store)
    clock.advance(60 * SEC)
    model = Model()
    runs = InvestigationRuns(store, model, "test-model", pacing=False)
    inv = await runs.ensure(case_id)
    assert inv is not None
    assert inv.mode == "rigged"
    assert inv.fallback is None
    assert model.calls == 0


async def test_restart_asks_the_model_again_and_honours_the_settings() -> None:
    clock = FakeClock()
    store = DemoStore(now=clock)
    case_id = escalate(store)
    clock.advance(60 * SEC)
    runs = InvestigationRuns(store, Model(confidence=0.6), "test-model", pacing=False)
    first = await runs.ensure(case_id)
    again = await runs.restart(case_id, L1Settings(owner_confidence=0.8))
    assert again is not None
    assert again is not first
    assert runs.get(case_id) is again
    assert again.mode == "model"
    assert again.verdict is not None
    assert again.verdict.owner == "unknown"
    assert again.verdict.gated


async def test_a_reset_demo_reusing_the_case_id_gets_a_fresh_investigation() -> None:
    clock = FakeClock()
    store = DemoStore(now=clock)
    case_id = escalate(store)
    runs = InvestigationRuns(store, None, None, pacing=False)
    first = await runs.ensure(case_id)
    command(store, {"type": "reset"})
    clock.advance(5 * SEC)
    assert escalate(store) == case_id
    second = await runs.ensure(case_id)
    assert second is not first


async def test_a_paced_run_works_in_the_background_on_the_engines_clock() -> None:
    clock = FakeClock()
    store = DemoStore(now=clock)
    case_id = escalate(store)
    runs = InvestigationRuns(store, None, None, poll_seconds=0.001)
    inv = await runs.ensure(case_id)
    assert inv is not None
    assert inv.status == "running"
    assert inv.calls == []
    plan = l1_seed().scenarios[5].plan
    due_at = slots(len(plan), 12 * SEC)
    for second in range(1, 13):
        clock.advance(SEC)
        await anyio.sleep(0.05)
        assert len(inv.calls) == len([s for s in due_at if s <= second * SEC])
    with anyio.fail_after(2):
        while inv.status != "done":
            await anyio.sleep(0.005)
    assert len(inv.calls) == len(plan)
    await runs.aclose()


async def test_only_a_few_model_runs_at_once_the_rest_are_rigged() -> None:
    store = DemoStore(now=FakeClock())
    case_id = escalate(store)
    runs = InvestigationRuns(store, Model(), "test-model", pacing=False, max_model_runs=0)
    inv = await runs.ensure(case_id)
    assert inv is not None
    assert inv.mode == "rigged"
    assert inv.fallback is not None
    assert "busy" in inv.fallback
