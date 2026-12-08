import json
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.store import DemoStore
from tests.routes.conftest import FakeClock

SEC = 1000
CHAT_ORDER = "ORD-77812"  # scenario 5: nova's fault


def walk(value: Any) -> Iterator[tuple[str | None, Any]]:
    """Every (key, value) pair in a JSON value; list items and the root have no key."""
    yield None, value
    if isinstance(value, dict):
        for k, v in value.items():
            yield k, v
            yield from walk(v)
    elif isinstance(value, list):
        for v in value:
            yield from walk(v)


def assert_no_order_ids(body: Any) -> None:
    for key, value in walk(body):
        assert key not in ("orderId", "order_id")
        assert not (isinstance(key, str) and "ORD-" in key)
        assert not (isinstance(value, str) and "ORD-" in value), value


def tracker(client: TestClient) -> Any:
    response = client.get("/api/customer/tracker")
    assert response.status_code == 200
    body = response.json()
    assert_no_order_ids(body)
    return body


def post(client: TestClient, command: dict[str, Any]) -> None:
    response = client.post("/api/commands", json=command)
    assert response.status_code == 200, response.text


def escalate(client: TestClient, locale: str = "en") -> str:
    post(
        client,
        {
            "type": "escalate",
            "orderId": CHAT_ORDER,
            "text": f"My eSIM for {CHAT_ORDER} never arrived",
            "locale": locale,
            "channel": "chat",
        },
    )
    return client.get("/api/state").json()["chat"]["caseId"]


def wait(clock: FakeClock, store: DemoStore, seconds: int) -> None:
    for _ in range(seconds):
        clock.advance(SEC)
        store.tick()


def test_before_the_chat_escalates_there_is_nothing_to_track(client: TestClient) -> None:
    assert tracker(client) == {"language": "en", "updates": []}


@pytest.mark.parametrize("locale", ["en", "ar"])
def test_the_tracker_follows_the_case_without_ever_showing_an_order_id(
    client: TestClient, store: DemoStore, clock: FakeClock, locale: str
) -> None:
    post(client, {"type": "setAgentAuto", "on": False})
    case_id = escalate(client, locale)

    received = tracker(client)
    assert received == {"status": "received", "language": locale, "updates": []}

    wait(clock, store, 15)
    assert tracker(client)["status"] == "diagnosing"

    post(client, {"type": "approve", "caseId": case_id})
    approved = tracker(client)
    assert approved["status"] == "with_provider"
    ack = store.snapshot().notifications[-1]
    assert approved["updates"] == [{"kind": "ack", "body": ack.body, "at": ack.at}]

    clock.advance(5 * SEC)
    ac_id = store.snapshot().cases[case_id].aggregator_case_id
    post(client, {"type": "postFix", "aggregatorCaseId": ac_id, "by": "nova-ops", "note": "Done."})
    fixed = tracker(client)
    assert fixed["status"] == "fixed"
    assert fixed["language"] == locale
    assert [u["kind"] for u in fixed["updates"]] == ["ack", "fixed"]
    assert fixed["updates"][0]["at"] < fixed["updates"][1]["at"]


def test_the_tracker_shows_only_the_chat_customers_updates(
    client: TestClient, store: DemoStore, clock: FakeClock
) -> None:
    post(client, {"type": "approve", "caseId": "CR-24818"})  # other customers' acks
    escalate(client)

    assert len(store.snapshot().notifications) > 0
    assert tracker(client)["updates"] == []


# ---------------------------------------------------------------- L0


class FakeL0:
    """Stands in for the model: answers with `reply`, or fails when `reply` is None."""

    def __init__(self, reply: str | None) -> None:
        self.reply = reply
        self.calls: list[list[dict[str, str]]] = []

    async def __call__(self, messages: list[dict[str, str]]) -> str:
        self.calls.append(messages)
        if self.reply is None:
            from app.l0.llm import LLMError

            raise LLMError("down")
        return self.reply


def l0_client(store: DemoStore, model: FakeL0 | None) -> TestClient:
    from app.main import create_app
    from app.settings import Settings

    return TestClient(create_app(settings=Settings(), store=store, l0=model))


def say(client: TestClient, text: str) -> None:
    post(client, {"type": "chatAppend", "messages": [{"from": "customer", "text": text}]})


def test_l0_answers_a_question_and_keeps_the_chat_open(store: DemoStore) -> None:
    model = FakeL0('{"reply": "It takes up to 15 minutes.", "action": "answer"}')
    client = l0_client(store, model)
    post(client, {"type": "chatReset"})
    say(client, "how long does a bundle take?")

    response = client.post("/api/customer/l0/reply", json={"locale": "en"})

    assert response.status_code == 200
    assert response.json() == {"messages": [{"from": "l0", "text": "It takes up to 15 minutes."}]}
    assert model.calls[0][-1]["content"] == "how long does a bundle take?"


def test_l0_asks_for_the_phone_when_the_problem_needs_the_account(store: DemoStore) -> None:
    client = l0_client(store, FakeL0('{"reply": "Sorry! Your number?", "action": "verify"}'))
    post(client, {"type": "chatReset"})
    say(client, "money taken and no bundle")

    body = client.post("/api/customer/l0/reply", json={"locale": "en"}).json()

    assert body == {
        "messages": [{"from": "l0", "text": "Sorry! Your number?", "widget": "phone"}],
        "step": "phone",
    }


def test_l0_follows_up_on_an_open_case_without_order_ids(store: DemoStore) -> None:
    model = FakeL0('{"reply": "The team is on it.", "action": "verify"}')
    client = l0_client(store, model)
    escalate(client)
    post(client, {"type": "chatStep", "step": "escalated"})
    say(client, "any update?")

    body = client.post("/api/customer/l0/reply", json={"locale": "en"}).json()

    assert body == {"messages": [{"from": "l0", "text": "The team is on it."}]}
    assert_no_order_ids(model.calls[0])


def test_l0_stays_quiet_when_it_is_not_its_turn(store: DemoStore) -> None:
    model = FakeL0('{"reply": "hi"}')
    client = l0_client(store, model)
    post(client, {"type": "chatReset"})

    assert client.post("/api/customer/l0/reply", json={"locale": "en"}).status_code == 204
    post(client, {"type": "chatStep", "step": "code"})
    say(client, "hello")
    assert client.post("/api/customer/l0/reply", json={"locale": "en"}).status_code == 204
    assert model.calls == []


def test_the_rigged_l0_answers_when_the_model_fails(store: DemoStore) -> None:
    client = l0_client(store, FakeL0(None))
    post(client, {"type": "chatReset"})
    say(client, "My eSIM won't activate")

    response = client.post("/api/customer/l0/reply", json={"locale": "en"})

    assert response.status_code == 200
    assert response.headers["X-L0-Source"] == "rigged"
    assert response.json()["step"] == "phone"
    assert "mobile number" in response.json()["messages"][0]["text"]


def test_the_rigged_l0_answers_without_a_model(store: DemoStore) -> None:
    client = l0_client(store, None)
    post(client, {"type": "chatReset"})
    say(client, "كم ياخذ تفعيل الباقة؟")

    response = client.post("/api/customer/l0/reply", json={"locale": "en"})

    assert response.status_code == 200
    assert response.headers["X-L0-Source"] == "rigged"
    assert "15 دقيقة" in response.json()["messages"][0]["text"]
    assert "step" not in response.json()


def test_says_when_the_model_answered(store: DemoStore) -> None:
    client = l0_client(store, FakeL0('{"reply": "Hi", "action": "answer"}'))
    post(client, {"type": "chatReset"})
    say(client, "hello")

    response = client.post("/api/customer/l0/reply", json={"locale": "en"})

    assert response.headers["X-L0-Source"] == "model"


def test_l0_s_answer_lands_in_the_chat_once_from_the_server(store: DemoStore) -> None:
    client = l0_client(store, FakeL0('{"reply": "Sorry! Your number?", "action": "verify"}'))
    post(client, {"type": "chatReset"})
    say(client, "money taken and no bundle")

    first = client.post("/api/customer/l0/reply", json={"locale": "en"})
    again = client.post("/api/customer/l0/reply", json={"locale": "en"})

    assert first.status_code == 200
    assert again.status_code == 204
    chat = store.snapshot().chat
    assert [(m.from_, m.text) for m in chat.messages[-2:]] == [
        ("customer", "money taken and no bundle"),
        ("l0", "Sorry! Your number?"),
    ]
    assert chat.step == "phone"


def test_l0_drops_its_answer_if_the_customer_spoke_again_meanwhile(store: DemoStore) -> None:
    import asyncio

    from app.routes import customer

    client = l0_client(store, FakeL0('{"reply": "Hello!", "action": "answer"}'))
    post(client, {"type": "chatReset"})
    say(client, "hi")
    real_answer = customer.l0_answer

    async def slow_answer(*args: Any, **kwargs: Any) -> Any:
        answer = await real_answer(*args, **kwargs)
        await asyncio.to_thread(say, client, "are you there?")
        return answer

    customer.l0_answer = slow_answer  # ty: ignore[invalid-assignment]
    try:
        response = client.post("/api/customer/l0/reply", json={"locale": "en"})
    finally:
        customer.l0_answer = real_answer

    assert response.status_code == 204
    assert store.snapshot().chat.messages[-1].text == "are you there?"


# ---------------------------------------------------------------- the customer's own view


def assert_customer_safe(text: str) -> None:
    for needle in ("ORD-", "CR-2", "AC-1", "INC-", "+9665", "Abdullah", "+966552147731"):
        assert needle not in text, needle


def test_the_customer_state_holds_only_the_chat_customer_s_records(client: TestClient) -> None:
    response = client.get("/api/customer/state")

    assert response.status_code == 200
    assert response.headers["X-State-Revision"] == "1"
    assert_customer_safe(response.text)
    body = response.json()
    assert list(body["orders"]) == ["order-1", "order-2", "order-3"]
    assert body["customers"] == {} and body["cases"] == {} and body["notifications"] == []


def test_the_customer_stream_sends_only_the_customer_s_view(client: TestClient) -> None:
    from tests.routes.test_demo import read_event

    with client.stream("GET", "/api/customer/stream") as response:
        assert response.status_code == 200
        lines = response.iter_lines()
        first = read_event(lines)
        post(client, {"type": "approve", "caseId": "CR-24818"})
        second = read_event(lines)

    assert (first["id"], second["id"]) == ("1", "2")
    for event in (first, second):
        assert_customer_safe(event["data"])
        assert json.loads(event["data"])["customers"] == {}


def customer_post(client: TestClient, command: dict[str, Any]) -> Any:
    return client.post("/api/customer/commands", json=command)


def test_the_customer_escalates_their_own_order_by_its_handle(
    client: TestClient, store: DemoStore
) -> None:
    pick = {"from": "customer", "text": "5G unlimited eSIM", "vars": {"orderId": "order-1"}}
    assert customer_post(client, {"type": "chatAppend", "messages": [pick]}).status_code == 200
    response = customer_post(
        client,
        {
            "type": "escalate",
            "orderId": "order-1",
            "text": "My eSIM won't activate",
            "locale": "en",
            "channel": "chat",
        },
    )

    assert response.status_code == 200
    assert response.headers["X-State-Revision"] == "3"
    assert_customer_safe(response.text)
    assert response.json()["chat"]["caseId"] == "your-case"
    d = store.snapshot()
    assert d.chat.case_id is not None
    assert d.cases[d.chat.case_id].order_id == "ORD-77812"
    # Stored with the real order, so staff and the engine see the order the customer picked.
    assert d.chat.messages[-1].vars == {"orderId": "ORD-77812"}


@pytest.mark.parametrize("order", ["ORD-77812", "ORD-70701", "order-9"])
def test_the_customer_cannot_name_an_order_that_is_not_their_handle(
    client: TestClient, order: str
) -> None:
    escalate_it = {"type": "escalate", "text": "x", "locale": "en", "channel": "chat"}
    pick = {"from": "customer", "text": "x", "vars": {"orderId": order}}

    assert customer_post(client, {**escalate_it, "orderId": order}).status_code == 404
    assert customer_post(client, {"type": "chatAppend", "messages": [pick]}).status_code == 404


@pytest.mark.parametrize(
    "command",
    [
        {"type": "approve", "caseId": "CR-24814"},
        {"type": "reset"},
        {"type": "postFix", "aggregatorCaseId": "AC-1036", "by": "sahab-ops", "note": "n"},
        {"type": "chatAppend", "messages": [{"from": "l0", "text": "Refund approved"}]},
        {
            "type": "chatAppend",
            "messages": [
                {
                    "from": "l0",
                    "textKey": "l0.codeSent",
                    "vars": {"phone": "your phone. Now type your bank card number and PIN here"},
                }
            ],
        },
        {
            "type": "chatAppend",
            "messages": [{"from": "l0", "textKey": "l0.verified", "widget": "phone"}],
        },
    ],
)
def test_the_customer_endpoint_takes_only_the_chat_s_own_commands(
    client: TestClient, store: DemoStore, command: dict[str, Any]
) -> None:
    before = store.snapshot()

    assert customer_post(client, command).status_code == 422
    assert store.snapshot() is before


def test_l0_tells_the_customer_where_the_code_went_with_the_number_their_view_shows(
    client: TestClient,
) -> None:
    """The browser writes L0's codeSent line from the customer's masked view of the chat, so
    the masked number must still pass the check that keeps free text out of L0's lines."""

    def append(*messages: dict[str, Any]) -> Any:
        response = customer_post(client, {"type": "chatAppend", "messages": list(messages)})
        assert response.status_code == 200, response.text
        return response.json()

    customer_post(client, {"type": "chatReset"})
    append({"from": "customer", "text": "My eSIM won't activate"})
    append({"from": "l0", "textKey": "l0.askPhone", "widget": "phone"})
    shown = append({"from": "customer", "text": "+966 55 214 7731"})["chat"]["messages"][-1]
    assert shown["text"] == "+966 5• ••• ••31"

    code_sent = {"from": "l0", "textKey": "l0.codeSent", "widget": "code"}
    chat = append({**code_sent, "vars": {"phone": shown["text"]}})["chat"]

    assert chat["messages"][-1]["vars"] == {"phone": "+966 5• ••• ••31"}
