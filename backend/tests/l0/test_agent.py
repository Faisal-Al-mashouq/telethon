import json

import pytest

from app.domain.content import content
from app.domain.types import ChatMessage
from app.l0.agent import (
    L0Context,
    build_messages,
    customer_language,
    faq,
    l0_answer,
    parse_answer,
)
from app.l0.llm import LLMError, Message

pytestmark = pytest.mark.anyio


def msg(sender: str, text: str | None = None, key: str | None = None, n: int = 0) -> ChatMessage:
    return ChatMessage.model_validate(
        {"id": f"m{n}", "at": n, "from": sender, "text": text, "textKey": key}
    )


GREETING = msg("l0", key="l0.greeting")


def describe(*customer: str) -> L0Context:
    return L0Context(
        step="describe",
        messages=[GREETING, *(msg("customer", t, n=i + 1) for i, t in enumerate(customer))],
    )


def test_follows_the_customer_s_script_not_the_ui() -> None:
    assert customer_language(describe("الشريحة ما تنزل").messages, "en") == "ar"
    assert customer_language(describe("my eSIM won't install").messages, "ar") == "en"
    assert customer_language(describe("123").messages, "ar") == "ar"


def test_sends_the_conversation_with_numbers_hidden() -> None:
    ctx = L0Context(
        step="describe",
        messages=[GREETING, msg("customer", "my number is +966 55 214 7731", n=1)],
    )

    messages = build_messages(ctx, "en")

    assert [m["role"] for m in messages] == ["system", "assistant", "user"]
    assert "214" not in messages[2]["content"]
    assert "[number hidden]" in messages[2]["content"]
    assert "Soob customer FAQ" in messages[0]["content"]


def test_writes_in_saudi_arabic_when_the_customer_does() -> None:
    system = build_messages(describe("الباقة ما اشتغلت"), "en")[0]["content"]

    assert "Saudi" in system


def test_gives_the_case_state_only_after_escalation() -> None:
    order = content().chat_orders[0]
    ctx = L0Context(
        step="escalated",
        messages=[msg("customer", "any update?")],
        orders=[order],
        status="with_provider",
        updates=["We found the cause."],
        hidden_ids=frozenset({order.id}),
    )

    system = build_messages(ctx, "en")[0]["content"]

    assert "operator brand that provides the service is fixing it" in system
    assert "We found the cause." in system
    assert order.plain_label.en in system
    assert order.id not in system
    assert "Case state" not in build_messages(describe("hi"), "en")[0]["content"]


def test_reads_a_verify_answer() -> None:
    raw = '{"reply": "Sorry! What is your number?", "action": "verify"}'
    answer = parse_answer(raw, describe())

    assert (answer.text, answer.action) == ("Sorry! What is your number?", "verify")


def test_reads_json_inside_a_code_fence() -> None:
    answer = parse_answer('```json\n{"reply": "Hi", "action": "answer"}\n```', describe())

    assert answer.text == "Hi"


def test_never_verifies_once_the_case_is_open() -> None:
    ctx = L0Context(step="escalated", messages=[])

    assert parse_answer('{"reply": "On it", "action": "verify"}', ctx).action == "answer"


def test_treats_an_unknown_action_as_an_answer() -> None:
    assert parse_answer('{"reply": "Hi", "action": "refund"}', describe()).action == "answer"


@pytest.mark.parametrize(
    "raw",
    [
        "not json",
        "[1, 2]",
        '{"action": "answer"}',
        '{"reply": "   "}',
        json.dumps({"reply": "x" * 701}),
        '{"reply": "Your order ORD-77812 is stuck"}',
    ],
)
def test_rejects_what_the_customer_must_not_see(raw: str) -> None:
    ctx = L0Context(step="describe", messages=[], hidden_ids=frozenset({"ORD-77812"}))

    with pytest.raises(LLMError):
        parse_answer(raw, ctx)


async def test_asks_the_model_and_checks_its_answer() -> None:
    seen: list[list[Message]] = []

    async def complete(messages: list[Message]) -> str:
        seen.append(messages)
        return '{"reply": "Let me check. Your Soob number?", "action": "verify"}'

    answer = await l0_answer(describe("money taken, no bundle"), complete, "en")

    assert answer.action == "verify"
    assert seen[0][-1] == {"role": "user", "content": "money taken, no bundle"}


def test_sends_the_model_only_the_latest_turns() -> None:
    from app.l0.agent import MAX_PROMPT_TURNS

    ctx = describe(*(f"message {i}" for i in range(MAX_PROMPT_TURNS + 25)))

    sent = build_messages(ctx, "en")

    assert sent[0]["role"] == "system"
    assert len(sent) == MAX_PROMPT_TURNS + 1
    assert sent[-1]["content"] == f"message {MAX_PROMPT_TURNS + 24}"


def test_the_faq_calls_nova_sahab_and_rawabi_operators() -> None:
    assert "aggregator" not in faq().lower()
    assert "operators" in faq()
