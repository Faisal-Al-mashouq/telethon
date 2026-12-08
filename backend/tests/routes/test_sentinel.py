import json
from collections import Counter
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.domain.types import dump
from app.sentinel.generator import build_population, make_event
from app.sentinel.runtime import SentinelRuntime
from tests.routes.conftest import FakeClock

BASE = "/api/sentinel"


def tick(clock: FakeClock, sentinel: SentinelRuntime, ms: int, step: int = 500) -> None:
    """Runs Sentinel's clock forward as the fast loop would."""
    end = clock() + ms
    while clock() < end:
        clock.advance(step)
        sentinel.tick()


def inject(client: TestClient, defect: str) -> dict[str, Any]:
    response = client.post(f"{BASE}/demo/inject", json={"defect": defect})
    assert response.status_code == 202, response.text
    return response.json()


def incident_id(client: TestClient, rule_id: str) -> str:
    items = client.get(f"{BASE}/incidents").json()["items"]
    return next(i["id"] for i in items if i["ruleId"] == rule_id)


def first_precase(client: TestClient, rule_id: str) -> dict[str, Any]:
    return client.get(f"{BASE}/precases", params={"ruleId": rule_id, "limit": 1}).json()["items"][0]


def event_body(n: int = 1, event_id: str = "live-1", **changes: Any) -> dict[str, Any]:
    pop = build_population()
    sub = pop.subscriber(pop.sets["background"][0])
    events = []
    for i in range(n):
        e = make_event(f"{event_id}-{i}", 1_760_000_000_000, "session.started", sub)
        events.append(dump(e) | changes)
    return {"events": events}


# Read -----------------------------------------------------------------------------------------


def test_state_is_the_opening_frame(client: TestClient) -> None:
    response = client.get(f"{BASE}/state")
    assert response.status_code == 200
    body = response.json()
    assert body["revision"] == 1
    assert body["metrics"] == {
        "contactsDeflected": 0,
        "preventedValueSar": 0,
        "affectedCustomers": 0,
    }
    assert body["incidents"] == [] and body["humanQueue"] == []
    assert body["live"] == {
        "subscribers": 12_000,
        "eventsPerSecond": 0,
        "fastLoopMs": 500,
        "slowLoopMs": 5000,
    }
    assert body["assumptions"] == {"costPerContactSar": 6.59, "deflectionWindowHours": 24}
    assert body["injected"] == {"payment": False, "esim": False, "silent": False, "control": False}
    assert len(body["playbooks"]) == 9


def test_metrics_endpoint(client: TestClient, clock: FakeClock, sentinel: SentinelRuntime) -> None:
    body = client.get(f"{BASE}/metrics").json()
    assert set(body) == {"metrics", "counters", "assumptions"}
    assert body["metrics"] == {
        "contactsDeflected": 0,
        "preventedValueSar": 0,
        "affectedCustomers": 0,
    }
    inject(client, "payment")
    tick(clock, sentinel, 6_000)
    body = client.get(f"{BASE}/metrics").json()
    assert body["metrics"]["contactsDeflected"] == 37
    assert body["metrics"]["preventedValueSar"] == pytest.approx(37 * 6.59)
    assert body["metrics"]["autoFixRate"] == 1.0
    assert body["counters"]["notificationsSent"] == 37
    assert body == {k: client.get(f"{BASE}/state").json()[k] for k in body}


def test_payment_inject_opens_one_soob_incident_within_two_seconds(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    body = inject(client, "payment")
    assert body["defect"] == "payment" and body["at"] == clock() and body["events"] > 37
    tick(clock, sentinel, 500)
    state = client.get(f"{BASE}/state").json()
    [incident] = state["incidents"]
    assert (incident["ruleId"], incident["owner"], incident["count"]) == ("INV-01", "soob", 37)
    assert incident["linkedChange"]["leadMs"] == 120_000
    assert incident["remediation"]["state"] == "auto_pending"
    assert len(state["recentPrecases"]) == 20
    assert all(p["latencyMs"] <= 2000 for p in state["recentPrecases"])


def test_each_defect_is_injected_once_and_unknown_ones_are_refused(client: TestClient) -> None:
    inject(client, "payment")
    again = client.post(f"{BASE}/demo/inject", json={"defect": "payment"})
    assert again.status_code == 409
    assert again.json()["code"] == "already_injected"
    assert client.post(f"{BASE}/demo/inject", json={"defect": "meteor"}).status_code == 422


def test_incidents_and_detail(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    assert client.get(f"{BASE}/incidents").json() == {"items": []}
    inject(client, "payment")
    tick(clock, sentinel, 500)
    inject(client, "esim")
    tick(clock, sentinel, 500)
    items = client.get(f"{BASE}/incidents").json()["items"]
    assert [i["ruleId"] for i in items] == ["INV-04", "INV-01"]  # newest first
    assert all("precaseIds" not in i for i in items)
    detail = client.get(f"{BASE}/incidents/{items[0]['id']}").json()
    assert len(detail["precaseIds"]) == 312
    assert detail["blastRadius"] == 312
    assert detail["ownerAggregatorId"] == "nova"
    missing = client.get(f"{BASE}/incidents/inc_999")
    assert missing.status_code == 404
    assert "inc_999" in missing.json()["detail"]


def test_precases_filter_and_page(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "payment")
    tick(clock, sentinel, 500)
    inject(client, "esim")
    tick(clock, sentinel, 500)
    all_ = client.get(f"{BASE}/precases").json()
    assert all_["total"] == 349 and len(all_["items"]) == 50
    assert all_["items"][0]["id"] == "pc_00349"
    page = client.get(f"{BASE}/precases", params={"ruleId": "INV-01", "limit": 10, "offset": 30})
    assert page.json()["total"] == 37 and len(page.json()["items"]) == 7
    esim = incident_id(client, "INV-04")
    by_incident = client.get(f"{BASE}/precases", params={"incidentId": esim, "limit": 200}).json()
    assert by_incident["total"] == 312 and len(by_incident["items"]) == 200
    open_ = client.get(f"{BASE}/precases", params={"status": "open"}).json()
    assert open_["total"] == 349
    for params in ({"limit": 0}, {"limit": 201}, {"offset": -1}, {"status": "lost"}):
        assert client.get(f"{BASE}/precases", params=params).status_code == 422
    one = client.get(f"{BASE}/precases/pc_00001").json()
    assert one["id"] == "pc_00001" and one["evidence"]
    assert client.get(f"{BASE}/precases/pc_99999").status_code == 404


def test_playbooks_list(client: TestClient) -> None:
    items = client.get(f"{BASE}/playbooks").json()["items"]
    assert [p["id"] for p in items] == [f"PB-0{n}" for n in range(1, 10)]
    pb03 = items[2]
    assert (pb03["runsAt"], pb03["auto"], pb03["enabled"], pb03["runs"]) == (
        "aggregator",
        False,
        True,
        0,
    )


# Ingest ---------------------------------------------------------------------------------------


def test_ingest_counts_duplicates(client: TestClient) -> None:
    body = event_body(3)
    first = client.post(f"{BASE}/events", json=body)
    assert first.status_code == 202
    assert first.json() == {"accepted": 3, "duplicates": 0}
    assert client.post(f"{BASE}/events", json=body).json() == {"accepted": 0, "duplicates": 3}


@pytest.mark.parametrize(
    "changes",
    [
        {"payload": {"msisdn": "x"}},
        {"payload": {"ref": "0551234567"}},
        {"orderId": "SB-5512345678"},
        {"subscriberId": "NOT-A-HASH"},
        {"msisdnMasked": "+966 5512 ••31"},
        {"msisdnMasked": "+966 55 123 45 67"},
        {"msisdnMasked": "05-512-345-67"},
        {"eventId": "0551234567"},
        {"payload": {f"k{n}": n for n in range(17)}},
        {"type": "carrier.pigeon"},
    ],
)
def test_ingest_refuses_personal_data_and_bad_events(
    client: TestClient, changes: dict[str, Any]
) -> None:
    assert client.post(f"{BASE}/events", json=event_body(1, **changes)).status_code == 422


def test_ingest_takes_one_to_two_hundred_events(client: TestClient) -> None:
    def small(n: int) -> dict[str, Any]:  # well under the 64 KB body limit
        return {"events": [{"eventId": f"m{i}", "ts": 1, "type": "notify.sent"} for i in range(n)]}

    assert client.post(f"{BASE}/events", json={"events": []}).status_code == 422
    assert client.post(f"{BASE}/events", json=small(201)).status_code == 422
    assert client.post(f"{BASE}/events", json=small(200)).status_code == 202


# The approval ---------------------------------------------------------------------------------


def test_t4_approve_runs_the_bulk_fix_to_309_verified_and_3_escalated(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "esim")
    tick(clock, sentinel, 500)
    esim = incident_id(client, "INV-04")
    before = client.get(f"{BASE}/incidents/{esim}").json()["remediation"]
    assert before["state"] == "awaiting_approval"
    assert before["approvalReasons"] == ["blast_radius", "partner_system"]
    response = client.post(f"{BASE}/incidents/{esim}/playbook", json={"approvedBy": "layla"})
    assert response.status_code == 202
    remediation = response.json()["remediation"]
    assert remediation["state"] == "running"
    assert remediation["approval"] == {"by": "layla", "at": clock()}
    tick(clock, sentinel, 15_000)
    after = client.get(f"{BASE}/incidents/{esim}").json()
    assert after["remediation"]["verified"] == 309
    assert after["remediation"]["escalated"] == 3
    assert after["remediation"]["state"] == "done"
    assert after["notifications"]["sent"] == {"fixed": 309, "fixing": 3}
    queue = client.get(f"{BASE}/state").json()["humanQueue"]
    assert len(queue) == 3 and {p["escalationReason"] for p in queue} == {"verify_failed"}
    again = client.post(f"{BASE}/incidents/{esim}/playbook", json={"approvedBy": "layla"})
    assert again.status_code == 409
    assert "code" not in again.json()


@pytest.mark.parametrize("who", ["l1", "nova-ops", "sentinel", "caserelay", "nobody"])
def test_approval_refuses_non_staff(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime, who: str
) -> None:
    inject(client, "esim")
    tick(clock, sentinel, 500)
    esim = incident_id(client, "INV-04")
    response = client.post(f"{BASE}/incidents/{esim}/playbook", json={"approvedBy": who})
    assert response.status_code == 422


def test_approving_an_unknown_incident_is_404(client: TestClient) -> None:
    response = client.post(f"{BASE}/incidents/inc_404/playbook", json={"approvedBy": "layla"})
    assert response.status_code == 404


def test_approving_an_auto_incident_is_409_without_a_code(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "payment")
    tick(clock, sentinel, 500)
    pay = incident_id(client, "INV-01")
    response = client.post(f"{BASE}/incidents/{pay}/playbook", json={"approvedBy": "layla"})
    assert response.status_code == 409 and "code" not in response.json()


# Kill switch ----------------------------------------------------------------------------------


def test_kill_switch_blocks_approval(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "esim")
    tick(clock, sentinel, 500)
    esim = incident_id(client, "INV-04")
    off = client.post(f"{BASE}/playbooks/PB-03/kill-switch", json={"enabled": False})
    assert off.status_code == 200
    assert off.json()["enabled"] is False
    response = client.post(f"{BASE}/incidents/{esim}/playbook", json={"approvedBy": "layla"})
    assert response.status_code == 409
    assert response.json()["code"] == "kill_switch"


def test_kill_switch_stops_the_payment_auto_fix(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "payment")
    tick(clock, sentinel, 500)
    client.post(f"{BASE}/playbooks/PB-01/kill-switch", json={"enabled": False})
    tick(clock, sentinel, 10_000)
    state = client.get(f"{BASE}/state").json()
    [incident] = state["incidents"]
    assert incident["remediation"]["state"] == "blocked_kill_switch"
    assert len(state["humanQueue"]) == 37
    assert {p["id"]: p["runs"] for p in state["playbooks"]}["PB-01"] == 0


def test_setting_a_switch_to_its_current_value_keeps_the_revision(
    client: TestClient, sentinel: SentinelRuntime
) -> None:
    client.get(f"{BASE}/state")
    revision = sentinel.revision
    response = client.post(f"{BASE}/playbooks/PB-01/kill-switch", json={"enabled": True})
    assert response.status_code == 200 and response.json()["enabled"] is True
    assert sentinel.revision == revision
    client.post(f"{BASE}/playbooks/PB-01/kill-switch", json={"enabled": False})
    assert sentinel.revision == revision + 1


def test_kill_switch_unknown_playbook_and_bad_body(client: TestClient) -> None:
    assert (
        client.post(f"{BASE}/playbooks/PB-42/kill-switch", json={"enabled": False}).status_code
        == 404
    )
    assert client.post(f"{BASE}/playbooks/PB-01/kill-switch", json={}).status_code == 422


# Pre-case actions -----------------------------------------------------------------------------


def test_remediating_a_capped_precase_needs_approval(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "esim")
    tick(clock, sentinel, 500)
    pc = first_precase(client, "INV-04")
    url = f"{BASE}/precases/{pc['id']}/remediate"
    response = client.post(url, json={"approvedBy": "layla"})
    assert response.status_code == 409
    assert response.json()["code"] == "needs_approval"
    assert client.post(url, json={"approvedBy": "l1"}).status_code == 422
    missing = client.post(f"{BASE}/precases/pc_99999/remediate", json={"approvedBy": "layla"})
    assert missing.status_code == 404


def test_remediating_an_escalated_precase_runs_the_fix(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "payment")
    tick(clock, sentinel, 500)
    client.post(f"{BASE}/playbooks/PB-01/kill-switch", json={"enabled": False})
    pc = first_precase(client, "INV-01")
    assert pc["status"] == "escalated"
    url = f"{BASE}/precases/{pc['id']}/remediate"
    blocked = client.post(url, json={"approvedBy": "majed"})
    assert blocked.status_code == 409 and blocked.json()["code"] == "kill_switch"
    client.post(f"{BASE}/playbooks/PB-01/kill-switch", json={"enabled": True})
    queued = client.post(url, json={"approvedBy": "majed"})
    assert queued.status_code == 202
    assert queued.json()["status"] == "remediating"
    tick(clock, sentinel, 3_000)
    done = client.get(f"{BASE}/precases/{pc['id']}").json()
    assert done["status"] == "resolved"
    assert [(a["by"], a["attempt"]) for a in done["actions"]] == [("majed", 1)]
    again = client.post(url, json={"approvedBy": "majed"})
    assert again.status_code == 409 and "code" not in again.json()


def test_verify_checks_a_verifying_precase_now(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "payment")
    tick(clock, sentinel, 500)
    pc = first_precase(client, "INV-01")
    url = f"{BASE}/precases/{pc['id']}/verify"
    assert client.post(url).status_code == 409
    tick(clock, sentinel, 1_500)
    response = client.post(url)
    assert response.status_code == 200
    assert response.json()["status"] in ("verifying", "resolved")
    assert client.post(f"{BASE}/precases/pc_99999/verify").status_code == 404


def test_reject_marks_a_false_positive(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "esim")
    tick(clock, sentinel, 500)
    pc = first_precase(client, "INV-04")
    url = f"{BASE}/precases/{pc['id']}/reject"
    assert client.post(url, json={"by": "nova-ops"}).status_code == 422
    response = client.post(url, json={"by": "layla"})
    assert response.status_code == 200 and response.json()["status"] == "false_positive"
    assert client.post(url, json={"by": "layla"}).status_code == 409
    assert client.post(f"{BASE}/precases/pc_99999/reject", json={"by": "layla"}).status_code == 404
    rate = client.get(f"{BASE}/metrics").json()["metrics"]["falsePositiveRate"]
    assert rate == pytest.approx(1 / 312)


# Reset ----------------------------------------------------------------------------------------


def test_reset_clears_everything_and_enables_every_playbook(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "payment")
    tick(clock, sentinel, 500)
    client.post(f"{BASE}/playbooks/PB-03/kill-switch", json={"enabled": False})
    before = sentinel.revision
    response = client.post(f"{BASE}/demo/reset")
    assert response.status_code == 200
    body = response.json()
    assert body["revision"] > before
    assert body["incidents"] == [] and body["recentPrecases"] == []
    assert all(p["enabled"] for p in body["playbooks"])
    assert body["injected"]["payment"] is False
    inject(client, "payment")  # once per reset, so allowed again


# The full script, end to end ------------------------------------------------------------------


def test_the_demo_script_ends_with_the_designed_numbers(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    inject(client, "payment")
    tick(clock, sentinel, 6_000)
    inject(client, "esim")
    tick(clock, sentinel, 500)
    client.post(
        f"{BASE}/incidents/{incident_id(client, 'INV-04')}/playbook", json={"approvedBy": "layla"}
    )
    tick(clock, sentinel, 15_000)
    inject(client, "silent")
    tick(clock, sentinel, 500)
    silent = client.get(f"{BASE}/incidents/{incident_id(client, 'SIL-01')}").json()
    assert silent["count"] == 412 and silent["ownerAggregatorId"] == "rawabi"
    assert silent["remediation"]["approvalReasons"] == [
        "blast_radius",
        "risk_tier",
        "partner_system",
    ]
    assert "20 ر.س" in silent["notifications"]["fixed"]["ar"]
    client.post(f"{BASE}/incidents/{silent['id']}/playbook", json={"approvedBy": "layla"})
    tick(clock, sentinel, 15_000)
    state = client.get(f"{BASE}/state").json()
    m = state["metrics"]
    assert (m["contactsDeflected"], m["affectedCustomers"]) == (751, 761)
    # At the deck's SAR 6.59 per contact the tile reads SAR 4,949.
    assert m["preventedValueSar"] == pytest.approx(751 * 6.59)
    assert round(m["preventedValueSar"]) == 4_949
    assert m["autoFixRate"] == 1.0 and m["falsePositiveRate"] == 0
    c = state["counters"]
    assert (c["verified"], c["escalated"], c["inboundContacts"], c["ticketsOpened"]) == (
        751,
        10,
        0,
        0,
    )
    statuses = Counter(i["status"] for i in state["incidents"])
    assert statuses == {"resolved": 1, "mitigating": 2}


# The stream -----------------------------------------------------------------------------------


def read_event(lines: Iterator[str]) -> dict[str, str]:
    event: dict[str, str] = {}
    for line in lines:
        if line == "":
            if event:
                return event
            continue
        name, _, value = line.partition(":")
        event[name or ":"] = value.removeprefix(" ")
    raise AssertionError(f"stream ended mid-event: {event}")


def test_the_stream_sends_the_snapshot_then_each_change_with_its_notices(
    client: TestClient, clock: FakeClock, sentinel: SentinelRuntime
) -> None:
    with client.stream("GET", f"{BASE}/stream") as response:
        assert response.status_code == 200
        assert response.headers["content-type"].startswith("text/event-stream")
        lines = response.iter_lines()
        first = read_event(lines)
        assert (first["event"], first["id"], first["retry"]) == ("snapshot", "1", "2000")
        assert json.loads(first["data"])["revision"] == 1
        inject(client, "payment")
        injected = read_event(lines)
        assert (injected["event"], injected["id"]) == ("snapshot", "2")
        assert "retry" not in injected
        clock.advance(500)
        sentinel.tick()
        names = [read_event(lines)["event"] for _ in range(3)]
        assert names == ["snapshot", "incident.opened", "precase.opened"]


def test_the_stream_ends_when_sentinel_closes(
    client: TestClient, sentinel: SentinelRuntime
) -> None:
    with client.stream("GET", f"{BASE}/stream") as response:
        lines = response.iter_lines()
        read_event(lines)
        sentinel.close()
        assert list(lines) == []
