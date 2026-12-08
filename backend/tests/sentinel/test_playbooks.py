from collections import Counter

import pytest

from app.sentinel.engine import SentinelEngine
from app.sentinel.generator import MIN, Population
from app.sentinel.models import CaseEscalatedNotice, CaseVerifiedNotice, PreCase
from app.sentinel.playbooks import (
    ACTIONS_PER_TICK,
    AUTO_DELAY_MS,
    PLAYBOOKS,
    VERIFY_TIMEOUT_MS,
    KillSwitchOn,
    NeedsApproval,
    NotActionable,
    NotAwaitingApproval,
    Plan,
    Remediator,
    action_key,
    approval_reasons,
    remediation_state,
)
from tests.sentinel.conftest import FakeClock, ev, tick_until


def inject(engine: SentinelEngine, clock: FakeClock, defect: str) -> None:
    engine.inject(defect, clock())  # ty: ignore[invalid-argument-type]
    engine.tick(clock.advance(500))


def incident_of(engine: SentinelEngine, rule_id: str):
    return next(r for r in engine.incidents.values() if r.rule_id == rule_id)


def precases_of(engine: SentinelEngine, rule_id: str) -> list[PreCase]:
    return [pc for pc in engine.precases.values() if pc.rule_id == rule_id]


# Registry and policy ------------------------------------------------------------------------


def test_the_registry_has_nine_playbooks_and_auto_is_derived() -> None:
    assert list(PLAYBOOKS) == [f"PB-0{n}" for n in range(1, 10)]
    auto = {p for p, spec in PLAYBOOKS.items() if spec.auto}
    assert auto == {"PB-01", "PB-02", "PB-06", "PB-09"}
    for spec in PLAYBOOKS.values():
        assert spec.auto == (spec.risk == "low" and spec.runs_at == "soob")
    assert {p for p, s in PLAYBOOKS.items() if s.runs_at == "aggregator"} == {
        "PB-03",
        "PB-04",
        "PB-05",
        "PB-07",
    }
    assert {p for p, s in PLAYBOOKS.items() if s.risk == "medium"} == {"PB-07", "PB-08"}


@pytest.mark.parametrize(
    ("plan", "blast", "reasons"),
    [
        (("PB-01",), 37, []),
        (("PB-01",), 201, ["blast_radius"]),
        (("PB-01",), 200, []),
        (("PB-03",), 312, ["blast_radius", "partner_system"]),
        (("PB-04", "PB-08"), 412, ["blast_radius", "risk_tier", "partner_system"]),
        (("PB-08",), 1, ["risk_tier"]),
    ],
)
def test_approval_reasons_in_contract_order(plan: tuple, blast: int, reasons: list[str]) -> None:
    assert approval_reasons(plan, blast) == reasons


def test_action_keys_name_the_precase_playbook_and_attempt() -> None:
    assert action_key("pc_00007", "PB-03", 2) == "pc_00007:PB-03:2"


def test_remediation_state_follows_the_table() -> None:
    auto = Plan(("PB-01",), [], 0, [])
    gated = Plan(("PB-03",), [], 0, ["partner_system"])
    assert remediation_state(None, 3, 0) == "idle"
    assert remediation_state(auto, 3, 0) == "auto_pending"
    assert remediation_state(gated, 3, 0) == "awaiting_approval"
    auto.started_at = 1
    assert remediation_state(auto, 1, 0) == "running"
    assert remediation_state(auto, 0, 2) == "running"
    assert remediation_state(auto, 0, 0) == "done"
    auto.blocked = True
    assert remediation_state(auto, 0, 0) == "blocked_kill_switch"


def test_partner_system_playbook_never_auto_runs() -> None:
    rem = Remediator({}, lambda *_: [], lambda _: None, lambda *_: None)
    plan = rem.plan_incident("inc_009", ("PB-03",), [], 150, 0, [])
    assert plan.reasons == ["partner_system"]
    rem.step(10 * AUTO_DELAY_MS, [])
    assert plan.started_at is None
    assert remediation_state(plan, 150, 0) == "awaiting_approval"


# The demo path ------------------------------------------------------------------------------


def test_payment_incident_auto_fixes_after_the_delay(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject(engine, clock, "payment")
    record = incident_of(engine, "INV-01")
    assert record.remediation is not None and record.remediation.state == "auto_pending"
    assert record.status == "open"
    tick_until(engine, clock, AUTO_DELAY_MS)
    assert record.remediation.state == "running"
    assert record.status == "mitigating"
    assert {a.by for pc in precases_of(engine, "INV-01") for a in pc.actions} == {"sentinel"}
    tick_until(engine, clock, 3_000)
    assert record.remediation.state == "done"
    assert record.status == "resolved"
    assert record.remediation.verified == 37
    assert all(pc.notified == "fixed" for pc in precases_of(engine, "INV-01"))


def test_bulk_approval_runs_in_batches_of_one_hundred(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject(engine, clock, "esim")
    record = incident_of(engine, "INV-04")
    assert record.id is not None
    engine.approve(record.id, "layla", clock())
    assert record.remediation is not None and record.remediation.state == "running"
    assert all(pc.status == "remediating" for pc in precases_of(engine, "INV-04"))
    engine.tick(clock.advance(500))
    acted = [pc for pc in precases_of(engine, "INV-04") if pc.actions]
    assert len(acted) == ACTIONS_PER_TICK
    assert {a.by for pc in acted for a in pc.actions} == {"layla"}


def test_t5_failed_verify_retries_once_then_escalates_never_resolved(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    inject(engine, clock, "esim")
    record = incident_of(engine, "INV-04")
    assert record.id is not None
    never = {s for s in pop.esim_failing if pop.outcomes[s] is None}
    assert len(never) == 3
    watched = [pc for pc in precases_of(engine, "INV-04") if pc.subscriber_id in never]
    engine.approve(record.id, "layla", clock())
    seen: dict[str, set[str]] = {pc.id: set() for pc in watched}
    for _ in range(40):
        engine.tick(clock.advance(500))
        for pc in watched:
            seen[pc.id].add(pc.status)
    for pc in watched:
        assert [(a.playbook_id, a.attempt) for a in pc.actions] == [("PB-03", 1), ("PB-03", 2)]
        assert all(a.verified_at is None for a in pc.actions)
        assert pc.status == "escalated"
        assert pc.escalation_reason == "verify_failed"
        assert pc.notified == "fixing"
        assert "resolved" not in seen[pc.id]


def test_at_most_two_automatic_actions_per_precase(
    engine: SentinelEngine, clock: FakeClock, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(engine.remediator, "_outcomes", lambda *_: [])  # nothing verifies
    inject(engine, clock, "payment")
    tick_until(engine, clock, AUTO_DELAY_MS + 3 * VERIFY_TIMEOUT_MS + 2_000)
    for pc in precases_of(engine, "INV-01"):
        assert [a.attempt for a in pc.actions] == [1, 2]
        assert {a.by for a in pc.actions} == {"sentinel"}
        assert (pc.status, pc.escalation_reason) == ("escalated", "verify_failed")
    assert engine.remediator.runs["PB-01"] == 74


def test_an_action_key_runs_once(engine: SentinelEngine, clock: FakeClock) -> None:
    inject(engine, clock, "payment")
    tick_until(engine, clock, AUTO_DELAY_MS)
    pc = precases_of(engine, "INV-01")[0]
    executed: Counter = Counter()
    engine.remediator._act(pc, ("PB-01",), 1, "sentinel", clock(), executed)
    assert len(pc.actions) == 1
    assert not executed
    keys = [a.key for p in engine.precases.values() for a in p.actions]
    assert len(keys) == len(set(keys))


def test_silent_plan_credits_everyone_once_and_resolves_only_on_the_data_fix(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject(engine, clock, "silent")
    record = incident_of(engine, "SIL-01")
    assert record.id is not None
    assert record.remediation is not None
    assert record.remediation.approval_reasons == ["blast_radius", "risk_tier", "partner_system"]
    assert record.remediation.credit_sar == 20
    engine.approve(record.id, "majed", clock())
    tick_until(engine, clock, 15_000)
    mine = precases_of(engine, "SIL-01")
    assert Counter(pc.status for pc in mine) == {"resolved": 405, "escalated": 7}
    for pc in mine:
        credits = [a for a in pc.actions if a.playbook_id == "PB-08"]
        assert len(credits) == 1 and credits[0].verified_at is not None
    assert engine.remediator.runs["PB-08"] == 412
    assert record.remediation.retried == 12


# Kill switch (T10) ---------------------------------------------------------------------------


def test_t10_kill_switch_stops_queued_auto_actions_immediately(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject(engine, clock, "payment")
    record = incident_of(engine, "INV-01")
    assert record.remediation is not None and record.remediation.state == "auto_pending"
    _, changed, notices = engine.set_playbook("PB-01", False, clock())
    assert changed
    assert notices == [
        CaseEscalatedNotice(count=37, reason="kill_switch", at=clock(), incident_id=record.id)
    ]
    mine = precases_of(engine, "INV-01")
    assert all((pc.status, pc.escalation_reason) == ("escalated", "kill_switch") for pc in mine)
    assert record.remediation.state == "blocked_kill_switch"
    tick_until(engine, clock, 10_000)
    assert engine.remediator.runs["PB-01"] == 0
    assert all(not pc.actions for pc in mine)
    # Turning it back on resumes nothing by itself.
    engine.set_playbook("PB-01", True, clock())
    tick_until(engine, clock, 5_000)
    assert engine.remediator.runs["PB-01"] == 0


def test_a_switch_already_off_blocks_the_plan_when_it_is_decided(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.set_playbook("PB-01", False, clock())
    inject(engine, clock, "payment")
    record = incident_of(engine, "INV-01")
    assert record.remediation is not None
    assert record.remediation.state == "blocked_kill_switch"
    assert {pc.escalation_reason for pc in precases_of(engine, "INV-01")} == {"kill_switch"}


def test_kill_switch_mid_run_drops_the_queue_but_sent_actions_still_verify(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject(engine, clock, "esim")
    record = incident_of(engine, "INV-04")
    assert record.id is not None
    engine.approve(record.id, "layla", clock())
    engine.tick(clock.advance(500))
    engine.set_playbook("PB-03", False, clock())
    tick_until(engine, clock, 10_000)
    mine = precases_of(engine, "INV-04")
    counts = Counter((pc.status, pc.escalation_reason) for pc in mine)
    assert counts[("escalated", "kill_switch")] >= 212
    assert counts[("resolved", None)] > 90
    assert engine.remediator.runs["PB-03"] == 100
    assert record.remediation is not None and record.remediation.state == "blocked_kill_switch"


def test_approval_refuses_while_a_playbook_is_stopped_and_twice(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject(engine, clock, "esim")
    record = incident_of(engine, "INV-04")
    assert record.id is not None
    engine.set_playbook("PB-03", False, clock())
    with pytest.raises(KillSwitchOn):
        engine.approve(record.id, "layla", clock())
    engine.set_playbook("PB-03", True, clock())
    engine.approve(record.id, "layla", clock())
    with pytest.raises(NotAwaitingApproval):
        engine.approve(record.id, "layla", clock())


def test_setting_the_same_value_changes_nothing(engine: SentinelEngine, clock: FakeClock) -> None:
    playbook, changed, notices = engine.set_playbook("PB-03", True, clock())
    assert (playbook.enabled, changed, notices) == (True, False, [])


# Standalone pre-cases and the per-pre-case commands ------------------------------------------


def test_a_standalone_precase_needing_approval_goes_to_a_person(
    engine: SentinelEngine, clock: FakeClock, pop: Population
) -> None:
    journey = engine.journeys[pop.sets["background"][0]]
    engine.ingest([ev("esim.code_issued", clock(), journey, "live-c", "SB-55001")], clock())
    tick_until(engine, clock, 10 * MIN + 500)
    [pc] = engine.precases.values()
    assert pc.incident_id is None and pc.status == "open"
    tick_until(engine, clock, AUTO_DELAY_MS)
    assert (pc.status, pc.escalation_reason, pc.notified) == ("escalated", "needs_human", "fixing")
    engine.remediate(pc.id, "layla", clock())
    assert pc.status == "remediating"
    tick_until(engine, clock, 3_000)
    assert pc.status == "resolved"
    assert [(a.playbook_id, a.attempt, a.by) for a in pc.actions] == [("PB-03", 1, "layla")]


def test_a_precase_of_an_incident_waiting_for_approval_needs_the_incident_approved(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    inject(engine, clock, "esim")
    pc = precases_of(engine, "INV-04")[0]
    with pytest.raises(NeedsApproval):
        engine.remediate(pc.id, "layla", clock())


def test_reject_marks_a_false_positive_once(engine: SentinelEngine, clock: FakeClock) -> None:
    inject(engine, clock, "esim")
    pc = precases_of(engine, "INV-04")[0]
    engine.reject(pc.id, clock())
    assert pc.status == "false_positive"
    with pytest.raises(NotActionable):
        engine.reject(pc.id, clock())


def test_verify_now_needs_a_verifying_precase(engine: SentinelEngine, clock: FakeClock) -> None:
    inject(engine, clock, "payment")
    pc = precases_of(engine, "INV-01")[0]
    with pytest.raises(NotActionable):
        engine.verify(pc.id, clock())
    tick_until(engine, clock, AUTO_DELAY_MS)
    assert pc.status == "verifying"
    clock.advance(2_500)
    engine._release(clock())
    _, notices = engine.verify(pc.id, clock())
    assert pc.status == "resolved"
    assert [(type(n), n.incident_id, n.count) for n in notices] == [
        (CaseVerifiedNotice, pc.incident_id, 1)
    ]


def test_a_resolved_precase_cannot_be_remediated(engine: SentinelEngine, clock: FakeClock) -> None:
    inject(engine, clock, "payment")
    tick_until(engine, clock, 5_000)
    pc = precases_of(engine, "INV-01")[0]
    with pytest.raises(NotActionable):
        engine.remediate(pc.id, "layla", clock())
