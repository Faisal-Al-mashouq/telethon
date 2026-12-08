from statistics import median

import pytest

from app.domain.types import dump
from app.sentinel.engine import SentinelEngine
from app.sentinel.metrics import assumptions, compute_counters, compute_metrics
from tests.sentinel.conftest import FakeClock, ev, tick_until


def full_script(engine: SentinelEngine, clock: FakeClock) -> None:
    """§14: payment, eSIM + approve, silent + approve, each run to the end."""
    engine.inject("payment", clock())
    tick_until(engine, clock, 6_000)
    engine.inject("esim", clock())
    engine.tick(clock.advance(500))
    esim = next(r for r in engine.incidents.values() if r.rule_id == "INV-04")
    assert esim.id is not None
    engine.approve(esim.id, "layla", clock())
    tick_until(engine, clock, 15_000)
    engine.inject("silent", clock())
    engine.tick(clock.advance(500))
    silent = next(r for r in engine.incidents.values() if r.rule_id == "SIL-01")
    assert silent.id is not None
    engine.approve(silent.id, "layla", clock())
    tick_until(engine, clock, 15_000)


def test_empty_engine_sends_three_metrics(engine: SentinelEngine) -> None:
    metrics = engine.metrics(25.0)
    assert dump(metrics) == {"contactsDeflected": 0, "preventedValueSar": 0, "affectedCustomers": 0}


def test_t8_metrics_has_six_fields_consistent_with_store(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    full_script(engine, clock)
    metrics = dump(engine.metrics(25.0))
    assert set(metrics) == {
        "contactsDeflected",
        "detectionP50Ms",
        "autoFixRate",
        "falsePositiveRate",
        "preventedValueSar",
        "affectedCustomers",
    }
    precases = list(engine.precases.values())
    resolved = [pc for pc in precases if pc.status == "resolved"]
    assert metrics["contactsDeflected"] == len(resolved) == 751
    assert metrics["preventedValueSar"] == 751 * 25 == 18_775
    assert metrics["affectedCustomers"] == len({pc.subscriber_id for pc in precases}) == 761
    assert metrics["autoFixRate"] == 1.0
    assert metrics["falsePositiveRate"] == 0.0
    assert metrics["detectionP50Ms"] == round(median(pc.latency_ms for pc in precases))
    assert metrics["detectionP50Ms"] <= 2_000
    counters = engine.snapshot(clock(), 1, 25.0).counters
    assert (counters.precases_total, counters.verified, counters.escalated) == (761, 751, 10)
    assert (counters.inbound_contacts, counters.tickets_opened) == (0, 0)
    assert counters.notifications_sent == 761
    assert counters.precases_open == 0


def test_a_contact_after_first_affected_is_not_deflected_and_is_counted(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.inject("payment", clock())
    tick_until(engine, clock, 6_000)
    pc = next(iter(engine.precases.values()))
    journey = engine.journeys[pc.subscriber_id]
    engine.ingest([ev("contact.inbound", clock(), journey, "c-1")], clock())
    engine.ingest([ev("ticket.opened", clock(), journey, "t-1")], clock())
    metrics = compute_metrics(engine.precases.values(), engine.journeys, 25.0)
    assert metrics.contacts_deflected == 36
    assert metrics.prevented_value_sar == 900
    counters = compute_counters(
        engine.precases.values(),
        engine.journeys,
        events_processed=0,
        incidents_open=0,
        notifications_sent=0,
    )
    assert (counters.inbound_contacts, counters.tickets_opened) == (1, 1)


def test_auto_fix_rate_counts_only_automatic_terminal_precases(
    engine: SentinelEngine, clock: FakeClock, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(engine.remediator, "_outcomes", lambda *_: [])
    engine.inject("payment", clock())
    tick_until(engine, clock, 3_000)
    assert engine.metrics(25.0).auto_fix_rate is None  # in flight: not terminal yet
    tick_until(engine, clock, 10_000)
    assert engine.metrics(25.0).auto_fix_rate == 0.0


def test_false_positive_rate_is_rejected_over_all(engine: SentinelEngine, clock: FakeClock) -> None:
    engine.inject("esim", clock())
    engine.tick(clock.advance(500))
    for pc in list(engine.precases.values())[:39]:
        engine.reject(pc.id, clock())
    assert engine.metrics(25.0).false_positive_rate == pytest.approx(39 / 312)


def test_assumptions_carry_the_cost_and_the_24h_window() -> None:
    assert dump(assumptions(30.0)) == {"costPerContactSar": 30.0, "deflectionWindowHours": 24}
