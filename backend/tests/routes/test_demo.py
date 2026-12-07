import json
import time
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.domain.types import dump
from app.store import DemoStore
from tests.routes.conftest import FakeClock

SEC = 1000


def tick_for(clock: FakeClock, store: DemoStore, seconds: int) -> None:
    """Runs the server clock forward one second at a time, as the ticker would."""
    for _ in range(seconds):
        clock.advance(SEC)
        store.tick()


def read_event(lines: Iterator[str]) -> dict[str, str]:
    """The next SSE event's fields; a comment line is kept under ':'."""
    event: dict[str, str] = {}
    for line in lines:
        if line == "":
            if event:
                return event
            continue
        name, _, value = line.partition(":")
        event[name or ":"] = value.removeprefix(" ")
    raise AssertionError(f"stream ended mid-event: {event}")


def snapshot_of(event: dict[str, str]) -> Any:
    assert event["event"] == "snapshot"
    return json.loads(event["data"])


def test_health(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_state_is_the_snapshot_exactly_as_the_front_end_reads_it(
    client: TestClient, store: DemoStore
) -> None:
    client.post("/api/commands", json={"type": "approve", "caseId": "CR-24814"})

    body = client.get("/api/state").json()

    assert body == dump(store.snapshot())
    assert "verdictEditedBy" not in json.dumps(body)  # absent optionals are left out, not null


def test_a_command_returns_the_new_snapshot(client: TestClient, store: DemoStore) -> None:
    before = store.snapshot()

    response = client.post("/api/commands", json={"type": "trigger", "scenarioId": 5})

    assert response.status_code == 200
    assert store.snapshot() is not before
    assert response.json() == dump(store.snapshot())
    assert len(response.json()["cases"]) == len(before.cases) + 1


def test_the_server_stamps_who_and_when(
    client: TestClient, store: DemoStore, clock: FakeClock
) -> None:
    clock.advance(42 * SEC)

    body = client.post("/api/commands", json={"type": "reveal", "caseId": "CR-24811"}).json()

    assert body["cases"]["CR-24811"]["actions"][-1] == {
        "kind": "revealed",
        "by": "layla",
        "at": clock.t,
    }


@pytest.mark.parametrize(
    ("command", "detail"),
    [
        ({"type": "approve", "caseId": "CR-missing"}, "Unknown case CR-missing"),
        (
            {"type": "postFix", "aggregatorCaseId": "AC-missing", "by": "nova-ops", "note": "x"},
            "Unknown aggregator case AC-missing",
        ),
        (
            {
                "type": "escalate",
                "orderId": "ORD-1",
                "text": "x",
                "locale": "en",
                "channel": "chat",
            },
            "Unknown order ORD-1",
        ),
    ],
)
def test_an_unknown_id_is_a_404_with_a_detail(
    client: TestClient, store: DemoStore, command: dict[str, Any], detail: str
) -> None:
    before = store.snapshot()

    response = client.post("/api/commands", json=command)

    assert response.status_code == 404
    assert response.json() == {"detail": detail}
    assert store.snapshot() is before


@pytest.mark.parametrize(
    "command",
    [
        {"type": "nope"},
        {"type": "reject", "caseId": "CR-24811", "reason": "  "},
        {"type": "spawn", "count": 500, "scenarioId": 1},
        {"type": "reassign", "caseId": "CR-24811", "assignee": "mallory"},
        {"type": "reveal", "caseId": "CR-24811", "by": "majed"},
    ],
)
def test_invalid_input_is_a_422(client: TestClient, command: dict[str, Any]) -> None:
    response = client.post("/api/commands", json=command)

    assert response.status_code == 422
    assert isinstance(response.json()["detail"], list)


def test_notifications_only_go_to_cases_an_approval_covers(
    client: TestClient, store: DemoStore, clock: FakeClock
) -> None:
    def post(command: dict[str, Any]) -> Any:
        response = client.post("/api/commands", json=command)
        assert response.status_code == 200, response.text
        return response.json()

    seed_aggregator_cases = set(store.snapshot().aggregator_cases)
    post({"type": "spawn", "count": 3, "scenarioId": 5})
    post({"type": "trigger", "scenarioId": 5})
    post({"type": "trigger", "scenarioId": 1})
    tick_for(clock, store, 30)

    state = client.get("/api/state").json()
    assert state["notifications"] == []
    assert set(state["aggregatorCases"]) == seed_aggregator_cases

    incident_id = state["cases"][_last_scenario_5(state)]["incidentId"]
    group = state["incidents"][incident_id]["caseIds"]
    assert len(group) == 4
    post({"type": "approve", "caseId": group[0]})
    # A late report joins the incident a human already approved, so that approval covers it.
    post({"type": "trigger", "scenarioId": 5})
    tick_for(clock, store, 40)

    state = client.get("/api/state").json()
    covered = set(state["incidents"][incident_id]["caseIds"])
    assert len(covered) == 5
    notified = {n["caseId"] for n in state["notifications"]}
    assert notified == covered
    kinds = {(n["caseId"], n["kind"]) for n in state["notifications"]}
    assert kinds == {(c, k) for c in covered for k in ("ack", "fixed")}
    assert len(set(state["aggregatorCases"]) - seed_aggregator_cases) == 1


def _last_scenario_5(state: Any) -> str:
    return next(c["id"] for c in reversed(state["cases"].values()) if c["scenarioId"] == 5)


def test_the_stream_sends_the_snapshot_then_every_change(
    client: TestClient, store: DemoStore
) -> None:
    with client.stream("GET", "/api/stream") as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        lines = response.iter_lines()

        assert snapshot_of(read_event(lines)) == dump(store.snapshot())
        client.post("/api/commands", json={"type": "trigger", "scenarioId": 1})
        assert snapshot_of(read_event(lines)) == dump(store.snapshot())


def test_the_stream_sends_a_keep_alive_comment_when_idle(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("fastapi.routing._PING_INTERVAL", 0.05)

    with client.stream("GET", "/api/stream") as response:
        lines = response.iter_lines()
        read_event(lines)

        assert read_event(lines) == {":": "ping"}


def test_the_stream_ends_when_the_store_closes(client: TestClient, store: DemoStore) -> None:
    with client.stream("GET", "/api/stream") as response:
        lines = response.iter_lines()
        read_event(lines)
        store.close()

        assert list(lines) == []


def test_a_client_leaving_the_stream_unsubscribes(client: TestClient, store: DemoStore) -> None:
    with client.stream("GET", "/api/stream") as response:
        lines = response.iter_lines()
        read_event(lines)
        assert store.subscriber_count == 1

    deadline = time.monotonic() + 5
    while store.subscriber_count and time.monotonic() < deadline:
        time.sleep(0.01)
    assert store.subscriber_count == 0
