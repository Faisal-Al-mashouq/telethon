import time
from collections import Counter
from dataclasses import replace

import pytest

from app.domain.types import dump
from app.sentinel.engine import AlreadyInjected, SentinelEngine
from app.sentinel.generator import DAY, HOUR, MIN, Population, inject_events
from app.sentinel.models import (
    COHORT_DIMS,
    IncidentOpenedNotice,
    PrecaseOpenedNotice,
)
from tests.sentinel.conftest import FakeClock, ev, tick_until


def inject_and_tick(engine: SentinelEngine, clock: FakeClock, defect: str) -> int:
    t = clock()
    engine.inject(defect, t)  # ty: ignore[invalid-argument-type]
    engine.tick(clock.advance(500))
    return t


def by_rule(engine: SentinelEngine, rule_id: str) -> list:
    return [pc for pc in engine.precases.values() if pc.rule_id == rule_id]


def test_construction_is_free_and_tick_is_a_no_op_until_first_use() -> None:
    engine = SentinelEngine()
    assert not engine.ready
    assert engine.population is None
    assert engine.subscribers == 0
    assert engine.tick(1).changed is False


def test_reset_builds_twelve_thousand_journeys_quickly(clock: FakeClock) -> None:
    engine = SentinelEngine(background=False)
    engine.reset(clock())  # warm the population cache
    start = time.perf_counter()
    engine.reset(clock())
    assert time.perf_counter() - start < 1.0
    assert engine.subscribers == 12_000
    assert engine.injected == {"payment": False, "esim": False, "silent": False, "control": False}


def test_inject_only_ingests_detection_happens_on_the_next_tick(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    response = engine.inject("payment", clock())
    assert response.defect == "payment"
    assert response.at == clock()
    assert response.events == len(inject_events(engine.population, "payment", clock()))  # ty: ignore[invalid-argument-type]
    assert engine.precases == {}
    assert engine.injected["payment"]


def test_each_defect_is_injected_once_per_reset(engine: SentinelEngine, clock: FakeClock) -> None:
    engine.inject("payment", clock())
    with pytest.raises(AlreadyInjected):
        engine.inject("payment", clock.advance(1_000))
    engine.reset(clock())
    engine.inject("payment", clock())


def test_inject_on_a_fresh_engine_resets_it_first(clock: FakeClock) -> None:
    engine = SentinelEngine(background=False)
    engine.inject("payment", clock())
    engine.tick(clock.advance(500))
    assert len(engine.precases) == 37


def test_t1_payment_without_order_opens_inv01_precase_within_2s(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    t = clock()
    engine.inject("payment", t)
    result = engine.tick(clock.advance(500))
    precases = list(engine.precases.values())
    assert len(precases) == 37
    assert {pc.rule_id for pc in precases} == {"INV-01"}
    assert {pc.severity for pc in precases} == {3}
    assert all(pc.latency_ms <= 2_000 for pc in precases)
    assert {pc.breach_at for pc in precases} == {t}
    assert min(pc.first_event_at for pc in precases) == t - 10 * MIN
    assert {pc.owner for pc in precases} == {"soob"}
    assert {pc.basis for pc in precases} == {"cohort"}
    assert {pc.subscriber_id for pc in precases} == set(pop.sets["payment_b"])
    assert [pc.id for pc in precases][:2] == ["pc_00001", "pc_00002"]
    assert result.opened == [pc.id for pc in precases]
    assert result.published == ["inc_001"]
    opened = [n for n in result.notices if isinstance(n, PrecaseOpenedNotice)]
    assert opened == [
        PrecaseOpenedNotice(rule_id="INV-01", count=37, incident_id="inc_001", at=t + 500)
    ]
    [incident_opened] = [n for n in result.notices if isinstance(n, IncidentOpenedNotice)]
    assert (incident_opened.incident_id, incident_opened.blast_radius) == ("inc_001", 37)


def test_latency_is_measured_from_breach_to_the_detecting_tick(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    t = clock()
    engine.inject("payment", t)
    engine.tick(t + 380)
    assert {pc.latency_ms for pc in engine.precases.values()} == {380}


def test_payment_incident(engine: SentinelEngine, clock: FakeClock) -> None:
    t = inject_and_tick(engine, clock, "payment")
    [incident] = engine.incident_models()
    assert incident.id == "inc_001"
    assert incident.signature == "INV-01|Card · PSP-2|soob"
    assert incident.cohort == {"paymentRoute": "Card · PSP-2"}
    assert (incident.owner, incident.basis, incident.confidence) == ("soob", "cohort", 0.9)
    assert incident.owner_aggregator_id is None
    assert (incident.count, incident.blast_radius) == (37, 37)
    assert incident.first_seen == t - 10 * MIN
    assert incident.opened_at == t + 500
    assert incident.detection_latency_ms == 500
    tri = incident.triangulation
    assert tri.row == 2
    assert tri.cell.state == "na"
    assert (tri.cohort.state, tri.cohort.value, tri.cohort.n, tri.cohort.z) == (
        "high",
        1.0,
        37,
        192.3,
    )
    assert (tri.line.state, tri.line.isolated, tri.line.n) == ("normal", 0, 37)
    change = incident.linked_change
    assert change is not None
    assert (change.change_id, change.kind, change.owner, change.lead_ms) == (
        "dep_soob_orders_412",
        "deploy",
        "soob",
        120_000,
    )
    assert [(r.label.en, r.n, r.affected) for r in incident.cohort_comparison] == [
        ("Card · PSP-2", 37, 37),
        ("Apple Pay · PSP-1", 52, 0),
        ("mada · PSP-1", 68, 0),
    ]
    assert incident.title.en == "Card payments via PSP-2 captured, no order created"
    assert incident.remediation.playbook_ids == ["PB-01"]
    assert incident.remediation.total == 37
    assert {pc.confidence for pc in engine.precases.values()} == {0.9}
    assert {pc.incident_id for pc in engine.precases.values()} == {"inc_001"}


def test_t2_replayed_events_open_no_duplicate_precase(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    t = clock()
    batch = inject_events(pop, "payment", t)
    first = engine.ingest(batch, t)
    assert (first.accepted, first.duplicates) == (len(batch), 0)
    engine.tick(clock.advance(500))
    assert len(engine.precases) == 37
    again = engine.ingest(batch, clock())
    assert (again.accepted, again.duplicates) == (0, len(batch))
    # A second capture for the same subscriber inside the window: no second pre-case, even
    # though the first one is auto-fixed and closed before the second becomes overdue.
    journey = engine.journeys[pop.sets["payment_b"][0]]
    engine.ingest([ev("payment.captured", clock(), journey, "replay-2", "SB-99001")], clock())
    tick_until(engine, clock, 2 * MIN)
    assert len(engine.precases) == 37
    assert all(pc.status == "resolved" for pc in engine.precases.values())


def test_t3_esim_cohort_defect_opens_one_aggregator_incident(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    t = inject_and_tick(engine, clock, "esim")
    assert len(engine.precases) == 312
    assert {pc.subscriber_id for pc in engine.precases.values()} == set(pop.esim_failing)
    assert all(pc.latency_ms <= 2_000 for pc in engine.precases.values())
    [incident] = engine.incident_models()
    assert incident.signature == "INV-04|Galaxy A56 5G|A566BXXS6CZK2|poolB|aggregator:nova"
    assert incident.blast_radius == 312 >= 300
    assert (incident.owner, incident.owner_aggregator_id, incident.basis) == (
        "aggregator",
        "nova",
        "cohort",
    )
    assert incident.cohort == {
        "deviceModel": "Galaxy A56 5G",
        "firmware": "A566BXXS6CZK2",
        "esimVendor": "B",
    }
    assert incident.confidence == 0.9
    assert incident.first_seen == t - (HOUR + 55 * MIN)
    change = incident.linked_change
    assert change is not None
    assert (change.change_id, change.owner, change.owner_aggregator_id, change.lead_ms) == (
        "NM-CHG-0877",
        "aggregator",
        "nova",
        300_000,
    )
    tri = incident.triangulation
    assert tri.row == 2
    assert tri.cell.state == "normal"
    assert tri.cell.value is not None and tri.cell.value <= 1.3
    assert (tri.cohort.state, tri.cohort.value, tri.cohort.n, tri.cohort.z) == (
        "high",
        0.18,
        1733,
        47.6,
    )
    assert (tri.line.state, tri.line.isolated) == ("normal", 0)
    assert [(r.label.en, r.n, r.affected, r.rate) for r in incident.cohort_comparison] == [
        ("Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B", 1733, 312, 0.18),
        ("Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool A", 400, 8, 0.02),
        ("Galaxy A56 5G · A566BXXS6CZJ1 · SM-DP+ pool B", 350, 7, 0.02),
        ("Other phones · SM-DP+ pool B", 1100, 22, 0.02),
        ("Other eSIM activations", 600, 12, 0.02),
    ]
    assert (
        incident.title.en
        == "eSIM downloads failing on Galaxy A56 5G (A566BXXS6CZK2) with SM-DP+ pool B profiles"
    )
    assert "5 minutes after a linked change" in incident.summary.en
    assert incident.evidence[0].event_id == "chg-nova-77"
    assert "18.0% of 1,733 activations" in incident.evidence[1].claim.en
    assert sum(incident.notifications.by_language.values()) == 312


def test_on_screen_labels_use_the_current_fleet_and_pool_words(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject_and_tick(engine, clock, "esim")
    inject_and_tick(engine, clock, "payment")
    tick_until(engine, clock, 10_000)
    shown = engine.snapshot(clock(), 1, 11).model_dump_json(by_alias=True)
    shown += "".join(line.model_dump_json() for line in engine.ticker(200))
    for stale in (
        "Pixel",
        "A15-2412",
        "vendor B",
        "eSIM B",
        "OneUI",
        "iOS 18",
        "chg_nova",
        "gw-route",
    ):
        assert stale not in shown
    assert "Galaxy A56 5G" in shown and "SM-DP+ pool B" in shown
    assert "Card payments via PSP-2 captured, no order created" in shown


def test_t6_healthy_control_and_background_open_no_precases(clock: FakeClock) -> None:
    engine = SentinelEngine()
    engine.reset(clock())
    engine.inject("control", clock())
    before = engine.events_processed
    tick_until(engine, clock, 10 * MIN)
    assert engine.events_processed - before > 10_000  # the feed ran for 10 simulated minutes
    assert 15 <= engine.events_per_second(clock()) <= 25
    assert engine.precases == {}
    assert engine.incidents == {}


def test_t7_silent_scan_finds_412_and_no_control_lines(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    t = inject_and_tick(engine, clock, "silent")
    silent = by_rule(engine, "SIL-01")
    assert len(silent) == len(engine.precases) == 412
    assert {pc.subscriber_id for pc in silent} == set(pop.silent_ids)
    assert {pc.first_event_at for pc in silent} == {t - 7 * DAY}
    assert {pc.breach_at for pc in silent} == {t}
    assert {pc.severity for pc in silent} == {2}
    assert all(pc.latency_ms <= 2_000 for pc in silent)
    [incident] = engine.incident_models()
    assert incident.signature == "SIL-01|Data-XL|apn-v14|aggregator:rawabi"
    assert incident.linked_change is None
    assert incident.confidence == 0.75
    assert incident.remediation.playbook_ids == ["PB-04", "PB-08"]
    assert [(r.n, r.affected) for r in incident.cohort_comparison] == [(430, 412), (1170, 0)]
    # The slow pass keeps scanning; idempotency keeps it at 412.
    tick_until(engine, clock, 30_000)
    assert len(engine.precases) == 412


def test_full_script_numbers(engine: SentinelEngine, clock: FakeClock) -> None:
    inject_and_tick(engine, clock, "payment")
    tick_until(engine, clock, 14_000)
    inject_and_tick(engine, clock, "esim")
    tick_until(engine, clock, 30_000)
    inject_and_tick(engine, clock, "silent")
    tick_until(engine, clock, 10_000)
    counts = Counter(pc.rule_id for pc in engine.precases.values())
    assert counts == {"INV-01": 37, "INV-04": 312, "SIL-01": 412}
    incidents = engine.incident_models()
    assert [i.id for i in incidents] == ["inc_003", "inc_002", "inc_001"]
    assert [i.count for i in incidents] == [412, 312, 37]
    assert [i.confidence for i in incidents] == [0.75, 0.9, 0.9]
    assert len({pc.subscriber_id for pc in engine.precases.values()}) == 761
    for incident in incidents:
        assert set(incident.cohort) <= COHORT_DIMS


def test_published_incident_is_stable(clock: FakeClock) -> None:
    engine = SentinelEngine()
    engine.reset(clock())
    inject_and_tick(engine, clock, "esim")
    volatile = {"status", "remediation", "notifications"}

    def frozen() -> str:
        [incident] = engine.incident_models()
        return str({k: v for k, v in dump(incident).items() if k not in volatile})

    before = frozen()
    tick_until(engine, clock, 10 * MIN)
    assert frozen() == before


def test_a_late_precase_refreshes_the_published_facts(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    # PB-01 stopped: the auto-fix would replay the orders and make route B healthy again.
    engine.set_playbook("PB-01", False, clock())
    inject_and_tick(engine, clock, "payment")
    journey = engine.journeys[pop.sets["payment_a"][0]]
    journey.payment_route = "Card · PSP-2"
    engine.ingest([ev("payment.captured", clock(), journey, "late-1", "SB-99002")], clock())
    tick_until(engine, clock, 61_000)
    [incident] = engine.incident_models()
    assert incident.count == 38
    assert incident.opened_at == clock() - 61_000


def test_a_live_trigger_below_five_stays_a_standalone_precase(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    journey = engine.journeys[pop.sets["background"][0]]
    engine.ingest([ev("payment.captured", clock(), journey, "live-1", "SB-77001")], clock())
    tick_until(engine, clock, 61_000)
    [pc] = engine.precases.values()
    assert pc.incident_id is None
    assert (pc.owner, pc.basis, pc.confidence) == ("unknown", "none", 0.4)
    assert engine.incidents == {}
    assert len(engine.groups) == 1


def test_an_unknown_subscriber_gets_a_journey_from_its_event(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    event = ev("payment.captured", clock(), None, "new-1", "SB-77002")
    event.subscriber_id = "00112233aabbccdd"
    event.msisdn_masked = "+966 5• ••• ••07"
    event.payment_route = "mada · PSP-1"
    engine.ingest([event], clock())
    tick_until(engine, clock, 61_000)
    [pc] = engine.precases.values()
    assert pc.subscriber_id == "00112233aabbccdd"
    assert pc.msisdn_masked == "+966 5• ••• ••07"


def test_ticker_is_newest_first_with_neutral_labels_and_marks(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject_and_tick(engine, clock, "esim")
    lines = engine.ticker()
    assert len(lines) == 30
    assert lines[0].event_id == engine.ticker(1)[0].event_id
    failed = next(
        line
        for line in engine.ticker(5_000)
        if line.type == "esim.download_failed" and line.mark == "violation"
    )
    assert failed.label is not None and failed.label.endswith("pool B")
    engine.reset(clock())
    inject_and_tick(engine, clock, "payment")
    change = next(line for line in engine.ticker(5_000) if line.type == "deploy.completed")
    assert change.mark == "change"
    assert change.label == "dep_soob_orders_412"
    capture = next(line for line in engine.ticker(5_000) if line.type == "payment.captured")
    assert capture.label in {"mada · PSP-1", "Card · PSP-2", "Apple Pay · PSP-1"}


def test_scheduled_events_are_released_at_their_time(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    journey = engine.journeys[pop.sets["background"][1]]
    capture = ev("payment.captured", clock(), journey, "s-1", "SB-77003")
    order = ev("order.created", clock() + 30_000, journey, "s-2", "SB-77003")
    engine.ingest([capture], clock())
    engine.schedule([order])
    engine.tick(clock.advance(20_000))
    assert "s-2" not in {line.event_id for line in engine.ticker()}
    tick_until(engine, clock, 60_000)
    assert "s-2" in {line.event_id for line in engine.ticker(100)}
    assert engine.precases == {}


def test_reset_clears_everything_and_replays_identically(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject_and_tick(engine, clock, "esim")
    first = [dump(pc) for pc in engine.precases.values()]
    engine.reset(clock())
    assert engine.precases == {}
    assert engine.incidents == {}
    assert engine.events_processed == 0
    clock.t = clock() - 500  # same inject time as before
    engine.inject("esim", clock())
    engine.tick(clock.advance(500))
    assert [dump(pc) for pc in engine.precases.values()] == first


def test_a_degraded_cell_points_at_the_operator_network(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    journey = engine.journeys[pop.sets["background"][2]]
    region = engine.cells[journey.cell_id].region
    for cell in [c for c in engine.cells.values() if c.region == region]:
        rate = 0.05 if cell.cell_id == journey.cell_id else 0.01
        engine.cells[cell.cell_id] = replace(cell, failure_rate=rate)
    engine.ingest([ev("esim.code_issued", clock(), journey, "cell-1", "SB-77004")], clock())
    tick_until(engine, clock, 10 * MIN + 500)
    [pc] = engine.precases.values()
    assert (pc.owner, pc.basis, pc.owner_aggregator_id) == ("operator", "cell", None)
    assert pc.confidence == 0.4


# Remediation on the demo path (part 2) -------------------------------------------------------


def test_t4_bulk_remediation_needs_approval_then_all_verified_or_escalated(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject_and_tick(engine, clock, "esim")
    tick_until(engine, clock, 10_000)
    [incident] = engine.incident_models()
    assert incident.remediation.needs_approval
    assert incident.remediation.state == "awaiting_approval"
    assert incident.remediation.approval_reasons == ["blast_radius", "partner_system"]
    assert all(not pc.actions for pc in engine.precases.values())
    approved = engine.approve(incident.id, "layla", clock())
    assert approved.remediation.state == "running"
    assert approved.remediation.approval is not None
    assert approved.remediation.approval.by == "layla"
    tick_until(engine, clock, 15_000)
    statuses = Counter(pc.status for pc in by_rule(engine, "INV-04"))
    assert statuses == {"resolved": 309, "escalated": 3}
    [incident] = engine.incident_models()
    r = incident.remediation
    assert (r.state, r.verified, r.escalated, r.pending, r.verifying) == ("done", 309, 3, 0, 0)
    assert r.retried == 8
    assert r.finished_at is not None and r.started_at is not None
    assert incident.status == "mitigating"  # escalations keep it open to people
    assert incident.notifications.sent.fixed == 309
    assert incident.notifications.sent.fixing == 3


def test_no_new_precases_after_remediation(engine: SentinelEngine, clock: FakeClock) -> None:
    for defect, rule in (("esim", "INV-04"), ("silent", "SIL-01")):
        inject_and_tick(engine, clock, defect)
        record = next(r for r in engine.incidents.values() if r.rule_id == rule)
        assert record.id is not None
        engine.approve(record.id, "layla", clock())
        tick_until(engine, clock, 15_000)
    total = len(engine.precases)
    assert total == 724
    tick_until(engine, clock, 5 * MIN)
    assert len(engine.precases) == total


def test_verify_events_show_as_fixes_in_the_ticker(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject_and_tick(engine, clock, "payment")
    tick_until(engine, clock, 5_000)
    marks = Counter(line.mark for line in engine.ticker(500))
    assert marks["fix"] == 37


def test_snapshot_is_small_and_complete(engine: SentinelEngine, clock: FakeClock) -> None:
    empty = dump(engine.snapshot(clock(), 1, 25.0))
    assert empty["incidents"] == [] and empty["recentPrecases"] == []
    assert empty["metrics"] == {
        "contactsDeflected": 0,
        "preventedValueSar": 0,
        "affectedCustomers": 0,
    }
    assert empty["live"]["subscribers"] == 12_000
    assert len(empty["playbooks"]) == 9
    inject_and_tick(engine, clock, "esim")
    engine.set_playbook("PB-03", False, clock())
    record = next(iter(engine.incidents.values()))
    assert record.id is not None
    snap = dump(engine.snapshot(clock(), 7, 25.0))
    assert snap["revision"] == 7 and snap["now"] == clock()
    assert len(snap["ticker"]) == 30
    assert len(snap["recentPrecases"]) == 20
    assert snap["recentPrecases"][0]["id"] == "pc_00312"
    assert snap["humanQueue"] == []  # awaiting approval: nothing was queued to drop
    assert snap["injected"]["esim"] is True
    assert {p["id"]: p["enabled"] for p in snap["playbooks"]}["PB-03"] is False
    assert "precaseIds" not in snap["incidents"][0]


def test_escalated_precases_fill_the_human_queue(engine: SentinelEngine, clock: FakeClock) -> None:
    inject_and_tick(engine, clock, "payment")
    engine.set_playbook("PB-01", False, clock())
    snap = dump(engine.snapshot(clock(), 2, 25.0))
    assert len(snap["humanQueue"]) == 37
    assert {p["escalationReason"] for p in snap["humanQueue"]} == {"kill_switch"}


def test_incident_detail_lists_its_precases(engine: SentinelEngine, clock: FakeClock) -> None:
    inject_and_tick(engine, clock, "payment")
    [record] = engine.incidents.values()
    assert record.id is not None
    detail = engine.incident_detail(record.id)
    assert len(detail.precase_ids) == 37


def test_events_per_second_is_not_diluted_right_after_a_reset(clock: FakeClock) -> None:
    engine = SentinelEngine(background=True)
    engine.reset(clock())
    tick_until(engine, clock, 3_000)
    early = engine.events_per_second(clock())
    tick_until(engine, clock, 3_000)
    later = engine.events_per_second(clock())
    # Measured over the 3 s since the reset, not as if the feed had been quiet for 5 s.
    assert early >= 0.8 * later
