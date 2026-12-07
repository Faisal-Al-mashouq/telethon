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
