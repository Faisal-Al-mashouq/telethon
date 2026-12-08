import json
from typing import Any

import pytest

from app.domain import engine
from app.domain.content import content
from app.l0.llm import LLMError
from app.l1.agent import (
    MAX_CALLS,
    CaseFacts,
    Investigation,
    L1Settings,
    case_facts,
    investigate,
)
from app.l1.seed import l1_seed

pytestmark = pytest.mark.anyio

T0 = 1_760_000_000_000
ORDER = "ORD-77812"


def facts() -> CaseFacts:
    d = engine.create_initial_data(T0)
    d = engine.escalate_from_chat(
        d, order_id=ORDER, text="My eSIM won't download", locale="en", channel="chat", now=T0
    )
    found = case_facts(d, d.chat.case_id or "")
    assert found is not None
    return found


class FakeModel:
    """Answers each turn from a script of JSON objects; an Exception in the script is raised."""

    def __init__(self, *turns: dict[str, Any] | str | Exception) -> None:
        self.turns = list(turns)
        self.seen: list[list[dict[str, str]]] = []

    async def __call__(self, messages: list[dict[str, str]]) -> str:
        self.seen.append(list(messages))
        if not self.turns:
            raise LLMError("script ran out")
        turn = self.turns.pop(0)
        if isinstance(turn, Exception):
            raise turn
        return turn if isinstance(turn, str) else json.dumps(turn)


def call(tool: str, **args: Any) -> dict[str, Any]:
    return {"thought": f"check {tool}", "tool": tool, "args": args}


def verdict(**overrides: Any) -> dict[str, Any]:
    v = {
        "owner": "aggregator",
        "aggregatorId": "nova",
        "confidence": 0.9,
        "summary": "Nova's API reports the eSIM profiles as not released.",
        "evidence": ["trace:4f9c2e7a1b0d8e63", "log:4f9c2e7a:2"],
    }
    return {"verdict": {**v, **overrides}}


async def run(model: FakeModel | None, settings: L1Settings | None = None) -> Investigation:
    snapshots: list[int] = []
    inv = await investigate(
        facts(),
        model,
        settings or L1Settings(),
        model_name="test-model",
        on_progress=lambda i: snapshots.append(len(i.calls)),
    )
    assert snapshots == sorted(snapshots)
    return inv


async def test_without_a_model_the_rigged_l1_walks_the_plan_and_gives_the_seeded_verdict() -> None:
    inv = await run(None)
    assert inv.mode == "rigged"
    assert inv.status == "done"
    assert inv.fallback is None
    plan = l1_seed().scenarios[5].plan
    assert [c.tool for c in inv.calls] == [p.tool for p in plan]
    assert inv.calls[0].args == {"order": ORDER}
    assert all(not c.error for c in inv.calls)
    seeded = content().scenarios[5].verdict
    assert inv.verdict is not None
    assert inv.verdict.owner == seeded.owner == "aggregator"
    assert inv.verdict.aggregator_id == "nova"
    assert inv.verdict.confidence == 0.92
    assert inv.verdict.matches_case
    assert "trace:4f9c2e7a1b0d8e63" in inv.verdict.evidence
    assert "deploys:none" not in inv.verdict.evidence


async def test_the_rigged_calls_are_spread_over_the_engines_investigation() -> None:
    inv = await run(None)
    ats = [c.at_ms for c in inv.calls]
    assert ats == sorted(ats)
    assert ats[0] > 0
    assert ats[-1] < 12_000  # scenario 5's verdict lands at +12 s


async def test_with_a_model_l1_calls_the_tools_it_asks_for_and_returns_its_verdict() -> None:
    model = FakeModel(
        call("logfire.query_traces", order=ORDER),
        call("logfire.query_logs", service="soob-esim", window=60, limit=3),
        verdict(),
    )
    inv = await run(model)
    assert inv.mode == "model"
    assert inv.model == "test-model"
    assert inv.fallback is None
    assert [c.tool for c in inv.calls] == ["logfire.query_traces", "logfire.query_logs"]
    assert inv.calls[0].reason == "check logfire.query_traces"
    assert inv.verdict is not None
    assert inv.verdict.owner == "aggregator"
    assert inv.verdict.confidence == 0.9
    assert inv.verdict.evidence == ["trace:4f9c2e7a1b0d8e63", "log:4f9c2e7a:2"]
    assert inv.verdict.matches_case
    # The tool's result went back to the model.
    assert "nova.get_esim_status" in model.seen[1][-1]["content"]


async def test_the_model_sees_the_case_and_the_tools_but_no_phone_number() -> None:
    model = FakeModel(verdict(evidence=[]))
    await run(model)
    prompt = "\n".join(m["content"] for m in model.seen[0])
    assert ORDER in prompt
    assert "logfire.query_traces" in prompt
    assert "runbooks.search" in prompt
    assert content().chat_customer.phone not in prompt


async def test_low_confidence_names_no_owner() -> None:
    model = FakeModel(
        call("logfire.query_traces", order=ORDER),
        verdict(confidence=0.4, evidence=["trace:4f9c2e7a1b0d8e63"]),
    )
    inv = await run(model, L1Settings(owner_confidence=0.5))
    assert inv.verdict is not None
    assert inv.verdict.owner == "unknown"
    assert inv.verdict.gated
    assert not inv.verdict.matches_case


async def test_evidence_it_never_saw_is_dropped() -> None:
    model = FakeModel(
        call("logfire.query_traces", order=ORDER),
        verdict(evidence=["trace:4f9c2e7a1b0d8e63", "log:made-up:9"]),
    )
    inv = await run(model)
    assert inv.verdict is not None
    assert inv.verdict.evidence == ["trace:4f9c2e7a1b0d8e63"]


async def test_a_verdict_citing_nothing_it_saw_falls_back_to_the_rigged_l1() -> None:
    model = FakeModel(verdict(evidence=["log:made-up:9"]))
    inv = await run(model)
    assert inv.mode == "rigged"
    assert inv.fallback is not None
    assert "evidence" in inv.fallback


@pytest.mark.parametrize(
    "bad",
    [
        LLMError("L0 model answered HTTP 401"),
        "not json",
        {"verdict": {"owner": "the moon", "confidence": 0.9, "summary": "x", "evidence": []}},
        {"tool": 42},
    ],
)
async def test_a_failing_model_hands_over_to_the_rigged_l1(bad: Any) -> None:
    model = FakeModel(call("logfire.query_traces", order=ORDER), bad, bad)
    inv = await run(model)
    assert inv.mode == "rigged"
    assert inv.fallback
    # The model's call stays; the rigged L1 carries on without repeating it.
    tools = [c.tool for c in inv.calls]
    assert tools[0] == "logfire.query_traces"
    assert tools.count("logfire.query_traces") == 1
    assert len(tools) == len(l1_seed().scenarios[5].plan)
    assert inv.verdict is not None
    assert inv.verdict.confidence == 0.92


async def test_a_tool_error_goes_back_to_the_model_so_it_can_recover() -> None:
    model = FakeModel(
        call("logfire.query_logs", service="billing"),
        call("logfire.query_logs", service="soob-esim"),
        verdict(evidence=["log:4f9c2e7a:2"]),
    )
    inv = await run(model)
    assert inv.mode == "model"
    assert inv.calls[0].error
    assert "unknown service" in model.seen[1][-1]["content"]


async def test_the_model_gets_at_most_max_calls_tools() -> None:
    turns = [call("runbooks.search", query=f"try {i}") for i in range(MAX_CALLS + 3)]
    model = FakeModel(*turns, verdict(evidence=["trace:4f9c2e7a1b0d8e63"]))
    inv = await run(model)
    assert len([c for c in inv.calls if c.tool == "runbooks.search"]) <= MAX_CALLS
    assert len(inv.calls) <= MAX_CALLS + len(l1_seed().scenarios[5].plan)


async def test_a_spent_time_budget_hands_over_to_the_rigged_l1() -> None:
    model = FakeModel(call("logfire.query_traces", order=ORDER), verdict())
    ticks = iter(range(0, 1_000_000, 100_000))
    inv = await investigate(
        facts(),
        model,
        L1Settings(time_budget=30),
        model_name="m",
        clock=lambda: next(ticks),
    )
    assert inv.mode == "rigged"
    assert inv.fallback is not None
    assert "time budget" in inv.fallback


async def test_case_facts_is_none_for_an_unknown_case() -> None:
    assert case_facts(engine.create_initial_data(T0), "CR-0") is None


async def test_the_prompt_calls_them_operators_and_keeps_the_owner_enum() -> None:
    model = FakeModel(verdict(evidence=[]))
    await run(model)
    prompt = "\n".join(m["content"] for m in model.seen[0])
    assert "operator.status" in prompt
    assert 'write "operator"' in prompt
    assert '"aggregator"' in prompt  # the owner value the verdict still returns
    ids_only = prompt.replace('"aggregator"', "").replace("soob|aggregator|", "")
    assert "aggregator" not in ids_only.replace("aggregatorId", "").lower()
