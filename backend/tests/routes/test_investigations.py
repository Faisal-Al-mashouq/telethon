import json
from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.l1.runs import InvestigationRuns
from app.main import create_app
from app.settings import Settings
from app.store import DemoStore

ORDER = "ORD-77812"


class Model:
    def __init__(self) -> None:
        self.calls = 0

    async def __call__(self, messages: list[dict[str, str]]) -> str:
        self.calls += 1
        if self.calls == 1:
            return json.dumps({"tool": "logfire.query_traces", "args": {"order": ORDER}})
        return json.dumps(
            {
                "verdict": {
                    "owner": "aggregator",
                    "aggregatorId": "nova",
                    "confidence": 0.6,
                    "summary": "Nova's SM-DP+ is failing.",
                    "evidence": ["trace:4f9c2e7a1b0d8e63"],
                }
            }
        )


@pytest.fixture
def model() -> Model:
    return Model()


@pytest.fixture
def l1_client(store: DemoStore, model: Model) -> Iterator[TestClient]:
    app = create_app(settings=Settings(), store=store, l1=model)
    # No lifespan here, so nothing could carry a background run between requests: run inline.
    app.state.l1_runs.pacing = False
    yield TestClient(app)


def escalate(client: TestClient) -> str:
    response = client.post(
        "/api/commands",
        json={
            "type": "escalate",
            "orderId": ORDER,
            "text": "My eSIM won't download",
            "locale": "en",
            "channel": "chat",
        },
    )
    assert response.status_code == 200
    return response.json()["chat"]["caseId"]


def test_an_unknown_case_is_404(l1_client: TestClient) -> None:
    assert l1_client.get("/api/cases/CR-0/investigation").status_code == 404
    assert l1_client.post("/api/cases/CR-0/investigation", json={}).status_code == 404


def test_the_console_reads_l1s_tool_calls_and_verdict(l1_client: TestClient) -> None:
    case_id = escalate(l1_client)
    body = l1_client.get(f"/api/cases/{case_id}/investigation").json()
    assert body["caseId"] == case_id
    assert body["status"] == "done"
    assert body["mode"] == "model"
    call = body["calls"][0]
    assert call["tool"] == "logfire.query_traces"
    assert call["ref"] == "trace:4f9c2e7a1b0d8e63"
    assert "smdp.authenticate_client" in call["finding"]
    assert isinstance(call["atMs"], int)
    assert body["verdict"]["owner"] == "aggregator"
    assert body["verdict"]["aggregatorId"] == "nova"
    assert body["verdict"]["evidence"] == ["trace:4f9c2e7a1b0d8e63"]


def test_reading_twice_doesnt_run_l1_twice(l1_client: TestClient, model: Model) -> None:
    case_id = escalate(l1_client)
    first = l1_client.get(f"/api/cases/{case_id}/investigation").json()
    second = l1_client.get(f"/api/cases/{case_id}/investigation").json()
    assert first == second
    assert model.calls == 2


def test_post_runs_l1_again_with_the_given_settings(l1_client: TestClient) -> None:
    case_id = escalate(l1_client)
    response = l1_client.post(f"/api/cases/{case_id}/investigation", json={"ownerConfidence": 0.8})
    assert response.status_code == 200
    verdict = response.json()["verdict"]
    assert verdict["owner"] == "unknown"
    assert verdict["gated"] is True


def test_settings_out_of_range_are_rejected(l1_client: TestClient) -> None:
    case_id = escalate(l1_client)
    response = l1_client.post(f"/api/cases/{case_id}/investigation", json={"timeBudget": 5})
    assert response.status_code == 422


def test_without_a_key_l1_is_rigged_and_says_so(store: DemoStore) -> None:
    app = create_app(settings=Settings(), store=store)
    app.state.l1_runs.pacing = False
    client = TestClient(app)
    case_id = escalate(client)
    body = client.get(f"/api/cases/{case_id}/investigation").json()
    assert body["mode"] == "rigged"
    assert "model" not in body
    assert len(body["calls"]) == 7
    assert body["verdict"]["confidence"] == 0.92
    assert body["verdict"]["matchesCase"] is True


def test_a_seeded_case_in_review_is_replayed(l1_client: TestClient, model: Model) -> None:
    body = l1_client.get("/api/cases/CR-24818/investigation").json()
    assert body["status"] == "done"
    assert body["mode"] == "rigged"
    assert model.calls == 0


def test_the_runs_are_the_apps(store: DemoStore) -> None:
    app = create_app(settings=Settings(), store=store)
    assert isinstance(app.state.l1_runs, InvestigationRuns)
