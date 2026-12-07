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
