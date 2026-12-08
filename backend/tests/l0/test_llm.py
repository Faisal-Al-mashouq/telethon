import json

import httpx
import pytest

from app.l0.llm import ChatCompletions, LLMError

pytestmark = pytest.mark.anyio


def _client(handler, model: str = "openai/gpt-oss-120b") -> ChatCompletions:
    return ChatCompletions(
        "https://llm.example.com/v1/", "sk-secret", model, transport=httpx.MockTransport(handler)
    )


def _ok(content: str) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


async def test_posts_the_conversation_and_returns_the_text() -> None:
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return _ok('{"reply": "hi"}')

    text = await _client(handler)([{"role": "user", "content": "hello"}])

    assert text == '{"reply": "hi"}'
    (request,) = seen
    assert str(request.url) == "https://llm.example.com/v1/chat/completions"
    assert request.headers["Authorization"] == "Bearer sk-secret"
    body = json.loads(request.content)
    assert body["model"] == "openai/gpt-oss-120b"
    assert body["messages"] == [{"role": "user", "content": "hello"}]
    assert body["response_format"] == {"type": "json_object"}
    assert body["reasoning_effort"] == "low"


async def test_only_asks_gpt_oss_models_for_a_short_think() -> None:
    bodies: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        bodies.append(json.loads(request.content))
        return _ok("{}")

    await _client(handler, model="llama-4")([{"role": "user", "content": "x"}])

    assert "reasoning_effort" not in bodies[0]


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(429, json={"error": "slow down"}),
        httpx.Response(200, json={"choices": []}),
        httpx.Response(200, text="not json"),
        _ok("   "),
    ],
)
async def test_raises_when_the_answer_is_unusable(response: httpx.Response) -> None:
    with pytest.raises(LLMError) as raised:
        await _client(lambda _: response)([{"role": "user", "content": "x"}])

    assert "sk-secret" not in str(raised.value)


async def test_raises_when_the_model_is_unreachable() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("down", request=request)

    with pytest.raises(LLMError, match="unreachable"):
        await _client(handler)([{"role": "user", "content": "x"}])


async def test_a_budget_lets_through_so_many_calls_a_minute_then_refuses() -> None:
    from app.l0.llm import CallBudget

    calls: list[int] = []
    now = [0.0]

    async def model(messages: list[dict[str, str]]) -> str:
        calls.append(1)
        return "ok"

    limited = CallBudget(model, per_minute=2, clock=lambda: now[0])

    assert await limited([]) == "ok"
    assert await limited([]) == "ok"
    with pytest.raises(LLMError, match="budget"):
        await limited([])
    now[0] = 61.0
    assert await limited([]) == "ok"
    assert len(calls) == 3
