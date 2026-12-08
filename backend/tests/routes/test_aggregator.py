import hmac
import logging
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.domain.content import content
from app.domain.types import DemoData
from app.logs import fields_of
from app.main import create_app
from app.privacy import mask_name, mask_phone
from app.settings import Settings
from app.store import DemoStore
from tests.routes.conftest import NOVA, RAWABI, bearer

# Approving the seed incident INC-0409 (rawabi, three customers) sends this aggregator case.
RAWABI_CASE = "AC-1038"
DENIED = {"detail": "Missing or invalid bearer token"}


def strings(value: Any) -> Iterator[str]:
    """Every string in a JSON value, keys included."""
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for k, v in value.items():
            yield k
            yield from strings(v)
    elif isinstance(value, list):
        for v in value:
            yield from strings(v)


def send_rawabi_case(client: TestClient) -> str:
    response = client.post("/api/commands", json={"type": "approve", "caseId": "CR-24818"})
    assert response.status_code == 200
    assert RAWABI_CASE in response.json()["aggregatorCases"]
    return RAWABI_CASE


def incident_customers(data: DemoData, aggregator_case_id: str) -> list[str]:
    return [
        c.customer_id for c in data.cases.values() if c.aggregator_case_id == aggregator_case_id
    ]


@pytest.fixture
def rawabi_case(client: TestClient) -> str:
    return send_rawabi_case(client)


@pytest.fixture
def nova_case(client: TestClient, store: DemoStore) -> str:
    """An approved nova case (scenario 5) that nova's simulated agent leaves alone."""
    client.post("/api/commands", json={"type": "setAgentAuto", "on": False})
    client.post("/api/commands", json={"type": "spawn", "count": 2, "scenarioId": 5})
    lead = next(i for i in store.snapshot().incidents.values() if i.scenario_id == 5).case_ids[0]
    client.post("/api/commands", json={"type": "approve", "caseId": lead})
    ac_id = store.snapshot().cases[lead].aggregator_case_id
    assert ac_id
    return ac_id


# ---------------------------------------------------------------- auth


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/api/aggregator/cases"),
        ("GET", "/api/aggregator/cases/AC-1034"),
        ("GET", "/api/aggregator/cases/AC-1034/evidence"),
        ("POST", "/api/aggregator/cases/AC-1034/status"),
        ("POST", "/api/aggregator/cases/AC-1034/fix"),
    ],
)
@pytest.mark.parametrize("headers", [{}, bearer("wrong"), {"Authorization": f"Basic {RAWABI}"}])
def test_every_route_needs_an_aggregator_token(
    client: TestClient, store: DemoStore, method: str, path: str, headers: dict[str, str]
) -> None:
    before = store.snapshot()

    response = client.request(method, path, headers=headers, json={"status": "acknowledged"})

    assert response.status_code == 401
    assert response.json() == DENIED
    assert response.headers["www-authenticate"] == "Bearer"
    assert store.snapshot() is before


def test_with_no_tokens_configured_every_call_is_refused(store: DemoStore) -> None:
    client = TestClient(create_app(settings=Settings(aggregator_tokens={}), store=store))

    response = client.get("/api/aggregator/cases", headers=bearer(NOVA))

    assert response.status_code == 401


# ---------------------------------------------------------------- list_open_cases


def test_an_aggregator_lists_only_its_own_cases(client: TestClient, rawabi_case: str) -> None:
    rawabi = client.get("/api/aggregator/cases", headers=bearer(RAWABI)).json()
    nova = client.get("/api/aggregator/cases", headers=bearer(NOVA)).json()

    # Open cases first, then fixed ones.
    assert [(c["id"], c["status"]) for c in rawabi] == [(rawabi_case, "new"), ("AC-1034", "fixed")]
    assert [c["id"] for c in nova] == ["AC-1031"]


def test_a_listed_case_is_a_summary(client: TestClient, store: DemoStore, rawabi_case: str) -> None:
    listed = client.get("/api/aggregator/cases", headers=bearer(RAWABI)).json()[0]

    ac = store.snapshot().aggregator_cases[rawabi_case]
    source = store.snapshot().cases[ac.source_case_id]
    assert listed == {
        "id": rawabi_case,
        "status": "new",
        "title": source.verdict.title.model_dump(),
        "customerCount": 3,
        "sentAt": ac.sent_at,
        "slaDueAt": ac.sla_due_at,
        "remindersSent": 0,
    }


# ---------------------------------------------------------------- get_case


def test_a_case_masks_its_customers(client: TestClient, store: DemoStore, rawabi_case: str) -> None:
    response = client.get(f"/api/aggregator/cases/{rawabi_case}", headers=bearer(RAWABI))

    assert response.status_code == 200
    body = response.json()
    data = store.snapshot()
    ids = incident_customers(data, rawabi_case)
    assert len(body["customers"]) == len(ids) == 3
    first = data.customers[ids[0]]
    assert body["customers"][0]["name"] == {
        "en": mask_name(first.name.en),
        "ar": mask_name(first.name.ar),
    }
    assert body["customers"][0]["phone"] == mask_phone(first.phone)
    assert body["thread"][0]["kind"] == "sent"


def test_no_response_carries_a_full_name_or_phone(
    client: TestClient, store: DemoStore, rawabi_case: str
) -> None:
    responses = [
        client.get("/api/aggregator/cases", headers=bearer(RAWABI)),
        client.get(f"/api/aggregator/cases/{rawabi_case}", headers=bearer(RAWABI)),
        client.get(f"/api/aggregator/cases/{rawabi_case}/evidence", headers=bearer(RAWABI)),
        client.post(
            f"/api/aggregator/cases/{rawabi_case}/status",
            headers=bearer(RAWABI),
            json={"status": "acknowledged"},
        ),
        client.post(
            f"/api/aggregator/cases/{rawabi_case}/fix",
            headers=bearer(RAWABI),
            json={"note": "Restarted the stuck worker."},
        ),
    ]

    data = store.snapshot()
    secrets: set[str] = set()
    for customer_id in incident_customers(data, rawabi_case):
        customer = data.customers[customer_id]
        secrets |= {customer.name.en, customer.name.ar, customer.phone, customer.phone[4:]}
        secrets |= {part for part in customer.name.en.split() if len(part) > 2}
    for response in responses:
        assert response.status_code == 200, response.text
        found = [(s, x) for s in strings(response.json()) for x in secrets if x in s]
        assert found == []


@pytest.mark.parametrize("path", ["", "/evidence"])
def test_another_aggregators_case_looks_like_a_missing_one(
    client: TestClient, rawabi_case: str, path: str
) -> None:
    theirs = client.get(f"/api/aggregator/cases/{rawabi_case}{path}", headers=bearer(NOVA))
    missing = client.get(f"/api/aggregator/cases/AC-9999{path}", headers=bearer(NOVA))

    assert theirs.status_code == missing.status_code == 404
    assert theirs.json() == {"detail": f"Unknown operator case {rawabi_case}"}
    assert missing.json() == {"detail": "Unknown operator case AC-9999"}


@pytest.mark.parametrize(
    ("path", "body"),
    [("/status", {"status": "acknowledged"}), ("/fix", {"note": "Not ours to fix."})],
)
def test_an_aggregator_cannot_act_on_another_aggregators_case(
    client: TestClient, store: DemoStore, rawabi_case: str, path: str, body: dict[str, str]
) -> None:
    before = store.snapshot()

    response = client.post(
        f"/api/aggregator/cases/{rawabi_case}{path}", headers=bearer(NOVA), json=body
    )

    assert response.status_code == 404
    assert store.snapshot() is before


# ---------------------------------------------------------------- get_evidence


def test_the_evidence_pack_carries_the_diagnosis_and_only_relevant_logs(
    client: TestClient, store: DemoStore, nova_case: str
) -> None:
    body = client.get(f"/api/aggregator/cases/{nova_case}/evidence", headers=bearer(NOVA)).json()

    data = store.snapshot()
    source = data.cases[data.aggregator_cases[nova_case].source_case_id]
    evidence = content().scenarios[source.scenario_id].evidence
    theirs = {s.service for s in evidence.trace if s.side == "aggregator"}
    kept = [log for log in evidence.logs if log.service in theirs or log.level != "info"]
    assert 0 < len(kept) < len(evidence.logs)
    assert body["aggregatorCaseId"] == nova_case
    assert body["verdict"] == source.verdict.model_dump(mode="json", by_alias=True)
    assert "editedBy" not in body
    assert body["approval"] == {"by": "layla", "at": source.actions[0].at}
    assert body["customerCount"] == 2
    assert body["evidence"]["traceId"] == evidence.trace_id
    assert len(body["evidence"]["trace"]) == len(evidence.trace)
    assert [log["message"] for log in body["evidence"]["logs"]] == [log.message for log in kept]


def test_the_evidence_pack_compares_the_owner_with_the_others_as_one_total(
    client: TestClient, nova_case: str
) -> None:
    response = client.get(f"/api/aggregator/cases/{nova_case}/evidence", headers=bearer(NOVA))
    body = response.json()
    assert body["peers"]["own"] == {"ok": 0, "total": 23}
    assert body["peers"]["others"] == {"ok": 61, "total": 63}
    assert body["peers"]["label"]["en"] == "eSIM profiles released in the last 3 hours"
    # An aggregator never sees another's name or numbers.
    assert "peers" not in body["evidence"]
    assert "rawabi" not in response.text.lower()
    assert "sahab" not in response.text.lower()


# ---------------------------------------------------------------- update_status


def test_an_aggregator_moves_its_case_forward(
    client: TestClient, store: DemoStore, rawabi_case: str
) -> None:
    url = f"/api/aggregator/cases/{rawabi_case}/status"

    acknowledged = client.post(url, headers=bearer(RAWABI), json={"status": "acknowledged"})
    fixing = client.post(url, headers=bearer(RAWABI), json={"status": "fixing"})

    assert acknowledged.status_code == fixing.status_code == 200
    assert acknowledged.json()["status"] == "acknowledged"
    assert fixing.json()["status"] == "fixing"
    assert [m["kind"] for m in fixing.json()["thread"]] == ["sent", "acknowledged", "status"]
    message = store.snapshot().aggregator_cases[rawabi_case].thread[-1]
    assert (message.from_, message.author) == ("aggregator", "rawabi-ops")


@pytest.mark.parametrize("status", ["acknowledged", "fixing"])
def test_a_case_never_moves_back_or_repeats_a_status(
    client: TestClient, store: DemoStore, rawabi_case: str, status: str
) -> None:
    url = f"/api/aggregator/cases/{rawabi_case}/status"
    client.post(url, headers=bearer(RAWABI), json={"status": "fixing"})
    before = store.snapshot()

    response = client.post(url, headers=bearer(RAWABI), json={"status": status})

    assert response.status_code == 409
    assert response.json() == {"detail": f"Case {rawabi_case} is fixing; it can only move forward"}
    assert store.snapshot() is before


@pytest.mark.parametrize("body", [{}, {"status": "fixed"}, {"status": "new"}, {"x": 1}])
def test_a_status_must_be_acknowledged_or_fixing(
    client: TestClient, rawabi_case: str, body: dict[str, Any]
) -> None:
    response = client.post(
        f"/api/aggregator/cases/{rawabi_case}/status", headers=bearer(RAWABI), json=body
    )

    assert response.status_code == 422


# ---------------------------------------------------------------- post_fix


def test_a_fix_closes_the_case_and_tells_every_customer(
    client: TestClient, store: DemoStore, rawabi_case: str
) -> None:
    seeded = len(store.snapshot().notifications)
    response = client.post(
        f"/api/aggregator/cases/{rawabi_case}/fix",
        headers=bearer(RAWABI),
        json={"note": {"en": "Fixed the sync job.", "ar": "أصلحنا مهمة المزامنة."}},
    )

    assert response.status_code == 200
    assert response.json()["status"] == "fixed"
    assert response.json()["thread"][-1]["body"] == {
        "en": "Fixed the sync job.",
        "ar": "أصلحنا مهمة المزامنة.",
    }
    data = store.snapshot()
    covered = [c.id for c in data.cases.values() if c.aggregator_case_id == rawabi_case]
    assert all(data.cases[c].stage == "fixed" for c in covered)
    fixed = {n.case_id for n in data.notifications[seeded:] if n.kind == "fixed"}
    assert fixed == set(covered)


def test_a_fixed_case_cannot_be_fixed_again(
    client: TestClient, store: DemoStore, rawabi_case: str
) -> None:
    url = f"/api/aggregator/cases/{rawabi_case}/fix"
    client.post(url, headers=bearer(RAWABI), json={"note": "Done."})
    before = store.snapshot()

    again = client.post(url, headers=bearer(RAWABI), json={"note": "Done again."})
    status = client.post(
        f"/api/aggregator/cases/{rawabi_case}/status",
        headers=bearer(RAWABI),
        json={"status": "fixing"},
    )

    assert again.status_code == 409
    assert again.json() == {"detail": f"Case {rawabi_case} is already fixed"}
    assert status.status_code == 409
    assert store.snapshot() is before


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"note": ""},
        {"note": "   "},
        {"note": {"en": "x"}},
        {"note": 3},
        {"note": "x" * 2001},
        {"note": {"en": "x", "ar": " "}},
        {"note": {"en": "x", "ar": "x" * 2001}},
    ],
)
def test_a_fix_needs_a_note(client: TestClient, rawabi_case: str, body: dict[str, Any]) -> None:
    response = client.post(
        f"/api/aggregator/cases/{rawabi_case}/fix", headers=bearer(RAWABI), json=body
    )

    assert response.status_code == 422


# ---------------------------------------------------------------- the MCP log


def test_every_successful_call_is_logged_against_the_case(
    client: TestClient, store: DemoStore, clock: Any, rawabi_case: str
) -> None:
    logged_before = len(store.snapshot().mcp_log)
    auth = bearer(RAWABI)
    url = f"/api/aggregator/cases/{rawabi_case}"

    client.get("/api/aggregator/cases", headers=auth)
    client.get(url, headers=auth)
    client.get(f"{url}/evidence", headers=auth)
    client.post(f"{url}/status", headers=auth, json={"status": "acknowledged"})
    client.post(f"{url}/fix", headers=auth, json={"note": "Done."})
    # Refused calls change nothing, so they aren't logged.
    client.post(f"{url}/fix", headers=auth, json={"note": "Again."})
    client.get(url, headers=bearer(NOVA))
    client.get(url)

    log = store.snapshot().mcp_log[logged_before:]
    assert [(a.tool, a.direction, a.aggregator_case_id) for a in log] == [
        ("list_open_cases", "in", rawabi_case),
        ("get_case", "in", rawabi_case),
        ("get_evidence", "in", rawabi_case),
        ("update_status", "in", rawabi_case),
        ("post_fix", "in", rawabi_case),
    ]
    assert [a.summary.en for a in log] == [
        "Listed open cases (1 new)",
        f"Read case {rawabi_case}",
        "Pulled the evidence pack",
        "Status set to acknowledged",
        f"Fix posted on {rawabi_case}",
    ]
    assert log[0].summary.ar == "عرض الحالات المفتوحة (1 جديدة)"
    assert log[3].summary.ar == "تحديث الحالة إلى مستلمة"


def test_an_agent_fix_is_logged_once(client: TestClient, store: DemoStore, nova_case: str) -> None:
    logged_before = len(store.snapshot().mcp_log)

    response = client.post(
        f"/api/aggregator/cases/{nova_case}/fix", headers=bearer(NOVA), json={"note": "Done."}
    )

    assert response.status_code == 200
    assert response.json()["thread"][-1]["from"] == "agent"
    assert response.json()["thread"][-1]["author"] == "nova-agent"
    log = store.snapshot().mcp_log[logged_before:]
    assert [(a.tool, a.aggregator_case_id) for a in log] == [("post_fix", nova_case)]


def test_a_fix_by_an_aggregator_with_no_ops_person_still_succeeds(
    client: TestClient, rawabi_case: str, monkeypatch: pytest.MonkeyPatch
) -> None:
    people = {k: v for k, v in content().people.items() if k != "rawabi-ops"}
    monkeypatch.setattr(content(), "people", people)

    response = client.post(
        f"/api/aggregator/cases/{rawabi_case}/fix", headers=bearer(RAWABI), json={"note": "Done."}
    )

    assert response.status_code == 200
    assert response.json()["thread"][-1]["author"] == "rawabi-ops"


READS = [
    "/api/aggregator/cases",
    "/api/aggregator/cases/AC-1034",
    "/api/aggregator/cases/AC-1034/evidence",
]


@pytest.mark.parametrize("url", READS)
def test_the_same_read_within_30s_is_logged_once(
    client: TestClient, store: DemoStore, clock: Any, url: str
) -> None:
    first = client.get(url, headers=bearer(RAWABI))
    after_first = store.snapshot()
    clock.advance(29_999)

    again = client.get(url, headers=bearer(RAWABI))

    assert again.status_code == 200
    assert again.json() == first.json()
    assert store.snapshot() is after_first


@pytest.mark.parametrize("url", READS)
def test_the_same_read_is_logged_again_after_30s(
    client: TestClient, store: DemoStore, clock: Any, url: str
) -> None:
    client.get(url, headers=bearer(RAWABI))
    logged = len(store.snapshot().mcp_log)
    clock.advance(30_000)

    client.get(url, headers=bearer(RAWABI))

    assert len(store.snapshot().mcp_log) == logged + 1


def test_a_different_read_is_logged_straight_away(client: TestClient, store: DemoStore) -> None:
    auth = bearer(RAWABI)
    logged = len(store.snapshot().mcp_log)

    client.get("/api/aggregator/cases/AC-1034", headers=auth)
    client.get("/api/aggregator/cases/AC-1034/evidence", headers=auth)
    client.get("/api/aggregator/cases", headers=auth)
    client.get("/api/aggregator/cases", headers=bearer(NOVA))
    send_rawabi_case(client)
    client.get("/api/aggregator/cases", headers=auth)  # one more new case: a different answer

    tools = [(a.tool, a.aggregator_case_id) for a in store.snapshot().mcp_log[logged:]]
    assert tools == [
        ("get_case", "AC-1034"),
        ("get_evidence", "AC-1034"),
        ("list_open_cases", "AC-1034"),
        ("list_open_cases", "AC-1031"),
        ("list_open_cases", RAWABI_CASE),
    ]


def test_a_read_after_a_reset_is_logged_again(client: TestClient, store: DemoStore) -> None:
    client.get("/api/aggregator/cases/AC-1034", headers=bearer(RAWABI))
    client.post("/api/commands", json={"type": "reset"})
    logged = len(store.snapshot().mcp_log)

    client.get("/api/aggregator/cases/AC-1034", headers=bearer(RAWABI))

    assert len(store.snapshot().mcp_log) == logged + 1


def test_a_call_is_broadcast_to_the_streams(client: TestClient, store: DemoStore) -> None:
    before = store.snapshot()

    client.get("/api/aggregator/cases", headers=bearer(NOVA))

    assert store.snapshot() is not before
    assert len(store.snapshot().mcp_log) == len(before.mcp_log) + 1


# ---------------------------------------------------------------- the server log


def aggregator_logs(caplog: pytest.LogCaptureFixture) -> list[dict[str, Any]]:
    return [
        fields_of(r)
        for r in caplog.records
        if r.name == "app.routes.aggregator" and r.getMessage() == "aggregator call"
    ]


def test_every_call_is_logged_with_its_outcome(
    client: TestClient, rawabi_case: str, caplog: pytest.LogCaptureFixture
) -> None:
    auth = bearer(RAWABI)
    url = f"/api/aggregator/cases/{rawabi_case}"

    with caplog.at_level(logging.INFO, logger="app.routes.aggregator"):
        client.get("/api/aggregator/cases", headers=auth)
        client.get(url, headers=auth)
        client.get(f"{url}/evidence", headers=auth)
        client.post(f"{url}/status", headers=auth, json={"status": "acknowledged"})
        client.post(f"{url}/fix", headers=auth, json={"note": "Done."})
        client.post(f"{url}/fix", headers=auth, json={"note": "Again."})
        client.get(url, headers=bearer(NOVA))
        client.get(url, headers=bearer("wrong"))

    assert aggregator_logs(caplog) == [
        {"aggregator": "rawabi", "tool": "list_open_cases", "case_id": None, "outcome": "ok"},
        {"aggregator": "rawabi", "tool": "get_case", "case_id": rawabi_case, "outcome": "ok"},
        {"aggregator": "rawabi", "tool": "get_evidence", "case_id": rawabi_case, "outcome": "ok"},
        {"aggregator": "rawabi", "tool": "update_status", "case_id": rawabi_case, "outcome": "ok"},
        {"aggregator": "rawabi", "tool": "post_fix", "case_id": rawabi_case, "outcome": "ok"},
        {"aggregator": "rawabi", "tool": "post_fix", "case_id": rawabi_case, "outcome": "conflict"},
        {"aggregator": "nova", "tool": "get_case", "case_id": rawabi_case, "outcome": "not_found"},
        {"aggregator": None, "tool": None, "case_id": None, "outcome": "unauthorized"},
    ]
    assert RAWABI not in caplog.text and "wrong" not in caplog.text


def test_a_token_is_compared_with_every_configured_token(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    compared: list[bytes] = []
    real = hmac.compare_digest

    def counting(a: bytes, b: bytes) -> bool:
        compared.append(b)
        return real(a, b)

    monkeypatch.setattr("app.routes.aggregator.hmac.compare_digest", counting)

    assert client.get("/api/aggregator/cases", headers=bearer(NOVA)).status_code == 200
    # nova's token is configured first, yet rawabi's is still compared: the time doesn't say which.
    assert sorted(compared) == sorted([NOVA.encode(), RAWABI.encode()])


# ---------------------------------------------------------------- return_case


def test_an_aggregator_returns_a_case_that_isnt_theirs_with_a_reason(
    client: TestClient, store: DemoStore, nova_case: str
) -> None:
    before = store.snapshot()
    reason = "These profiles were released at 09:35 on our side."
    response = client.post(
        f"/api/aggregator/cases/{nova_case}/return", headers=bearer(NOVA), json={"reason": reason}
    )

    assert response.status_code == 200
    assert response.json()["status"] == "returned"
    after = store.snapshot()
    ac = after.aggregator_cases[nova_case]
    assert ac.status == "returned"
    assert ac.thread[-1].kind == "returned"
    assert ac.thread[-1].body.en == reason
    covered = [c for c in before.cases.values() if c.aggregator_case_id == nova_case]
    assert len(covered) == 2
    for c in covered:
        back = after.cases[c.id]
        assert back.stage == "review"
        assert back.aggregator_case_id is None
        assert back.actions[-1].kind == "returned"
        assert back.actions[-1].note == reason
    # Nobody is told anything new.
    assert after.notifications == before.notifications


@pytest.mark.parametrize("body", [{}, {"reason": ""}, {"reason": "   "}, {"reason": "x" * 2001}])
def test_a_return_needs_a_reason(client: TestClient, nova_case: str, body: dict[str, Any]) -> None:
    response = client.post(
        f"/api/aggregator/cases/{nova_case}/return", headers=bearer(NOVA), json=body
    )
    assert response.status_code == 422


def test_a_returned_case_cant_be_returned_fixed_or_moved_again(
    client: TestClient, store: DemoStore, nova_case: str
) -> None:
    url = f"/api/aggregator/cases/{nova_case}"
    client.post(f"{url}/return", headers=bearer(NOVA), json={"reason": "Not ours."})
    before = store.snapshot()

    again = client.post(f"{url}/return", headers=bearer(NOVA), json={"reason": "Still not ours."})
    fix = client.post(f"{url}/fix", headers=bearer(NOVA), json={"note": "Fixed."})
    moved = client.post(f"{url}/status", headers=bearer(NOVA), json={"status": "fixing"})

    for response in (again, fix, moved):
        assert response.status_code == 409
        assert response.json() == {"detail": f"Case {nova_case} was returned to Soob"}
    assert store.snapshot() is before


def test_an_aggregator_cant_return_another_aggregators_case(
    client: TestClient, store: DemoStore, nova_case: str
) -> None:
    before = store.snapshot()
    response = client.post(
        f"/api/aggregator/cases/{nova_case}/return",
        headers=bearer(RAWABI),
        json={"reason": "Not ours."},
    )
    assert response.status_code == 404
    assert store.snapshot() is before


def test_a_returned_case_lists_with_the_closed_ones(client: TestClient, nova_case: str) -> None:
    client.post(
        f"/api/aggregator/cases/{nova_case}/return", headers=bearer(NOVA), json={"reason": "No."}
    )
    listed = client.get("/api/aggregator/cases", headers=bearer(NOVA)).json()
    statuses = [c["status"] for c in listed] if isinstance(listed, list) else None
    assert statuses is not None
    assert statuses[-1] in ("fixed", "returned")
    assert statuses.index("returned") >= len(
        [s for s in statuses if s not in ("fixed", "returned")]
    )
