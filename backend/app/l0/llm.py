"""A minimal client for any OpenAI-compatible chat completions API (Groq, OpenRouter, vLLM...)."""

import time
from collections import deque
from collections.abc import Awaitable, Callable
from typing import Any

import httpx

Message = dict[str, str]
# Messages in, the model's raw text out. Tests and the rule-based fallback swap this out.
Complete = Callable[[list[Message]], Awaitable[str]]


class LLMError(RuntimeError):
    """The model didn't answer usably. The message never includes the API key."""


class ChatCompletions:
    def __init__(
        self,
        base_url: str,
        api_key: str,
        model: str,
        *,
        timeout: float = 12.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self._url = f"{base_url.rstrip('/')}/chat/completions"
        self._headers = {"Authorization": f"Bearer {api_key}"}
        self._model = model
        self._timeout = timeout
        self._transport = transport

    def _body(self, messages: list[Message]) -> dict[str, Any]:
        body: dict[str, Any] = {
            "model": self._model,
            "messages": messages,
            "temperature": 0.3,
            "max_completion_tokens": 1200,
            "response_format": {"type": "json_object"},
        }
        # Open-weights gpt-oss models think first; a short think keeps a chat reply fast.
        if "gpt-oss" in self._model:
            body["reasoning_effort"] = "low"
        return body

    async def __call__(self, messages: list[Message]) -> str:
        try:
            async with httpx.AsyncClient(
                timeout=self._timeout, transport=self._transport
            ) as client:
                response = await client.post(
                    self._url, headers=self._headers, json=self._body(messages)
                )
        except httpx.HTTPError as e:
            raise LLMError(f"L0 model unreachable: {type(e).__name__}") from None
        if response.status_code != 200:
            raise LLMError(f"L0 model answered HTTP {response.status_code}")
        try:
            content = response.json()["choices"][0]["message"]["content"]
        except (ValueError, KeyError, IndexError, TypeError):
            raise LLMError("L0 model answered in an unexpected shape") from None
        if not isinstance(content, str) or not content.strip():
            raise LLMError("L0 model answered with no text")
        return content


class CallBudget:
    """At most `per_minute` model calls in any 60 seconds; past that, LLMError, so L0 answers by
    its rules. Unauthenticated customers reach the model, and this keeps them from draining the
    provider's quota before or during the demo."""

    def __init__(
        self,
        complete: Complete,
        per_minute: int,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._complete = complete
        self._per_minute = per_minute
        self._clock = clock
        self._calls: deque[float] = deque()

    async def __call__(self, messages: list[Message]) -> str:
        now = self._clock()
        while self._calls and now - self._calls[0] >= 60:
            self._calls.popleft()
        if len(self._calls) >= self._per_minute:
            raise LLMError("L0 model call budget spent for this minute")
        self._calls.append(now)
        return await self._complete(messages)
