from collections import Counter
from datetime import UTC, datetime

import pytest

from app.domain.types import dump
from app.sentinel.cohorts import cell_ratio
from app.sentinel.generator import (
    DAY,
    HOUR,
    MIN,
    SEED,
    Population,
    background_batch,
    build_population,
    deploy_version,
    inject_events,
    outcome_events,
    pseudonym,
)
from app.sentinel.models import SentinelEvent

T = 1_765_274_400_000


@pytest.fixture(scope="module")
def pop() -> Population:
    return build_population(SEED)


def attrs(pop: Population, name: str) -> list:
    return [pop.subscriber(s) for s in pop.sets[name]]


def test_population_is_cached_and_deterministic(pop: Population) -> None:
    assert build_population(SEED) is pop
    again = build_population.__wrapped__(SEED)
    assert again.subscribers == pop.subscribers
    assert again.sets == pop.sets


def test_twelve_thousand_unique_hashed_masked_subscribers(pop: Population) -> None:
    ids = [s.subscriber_id for s in pop.subscribers]
    assert len(ids) == 12_000 == len(set(ids))
    assert all(len(i) == 16 and int(i, 16) >= 0 and i == i.lower() for i in ids)
    assert all(s.msisdn_masked.startswith("+966 5• ••• ••") for s in pop.subscribers)


def test_pseudonym_is_a_keyed_hash() -> None:
    import hashlib

    assert pseudonym("+966552147731") != hashlib.sha256(b"+966552147731").hexdigest()[:16]
    assert pseudonym("+966552147731") == pseudonym("+966552147731")


def test_aggregator_split(pop: Population) -> None:
    by_agg = Counter(s.aggregator_id for s in pop.subscribers)
    assert by_agg == {"nova": 5_000, "rawabi": 4_000, "sahab": 3_000}


def test_language_is_about_seventy_percent_arabic(pop: Population) -> None:
    share = sum(s.language == "ar" for s in pop.subscribers) / 12_000
    assert 0.67 < share < 0.73


def test_planted_set_sizes(pop: Population) -> None:
    sizes = {name: len(ids) for name, ids in pop.sets.items()}
    assert sizes == {
        "esim_defect": 1_733,
        "esim_sibling_1": 400,
        "esim_sibling_2": 350,
        "esim_sibling_3": 1_100,
        "esim_sibling_4": 600,
        "silent": 1_600,
        "payment_b": 37,
        "payment_a": 68,
        "payment_c": 52,
        "control_esim": 500,
        "control_payment": 200,
        "background": 5_360,
    }


def test_sets_are_disjoint_and_cover_everyone(pop: Population) -> None:
    every = [s for ids in pop.sets.values() for s in ids]
    assert len(every) == len(set(every)) == 12_000


def test_esim_cohort_attributes(pop: Population) -> None:
    def cohort(name: str) -> set[tuple[str, str, str, str]]:
        return {
            (s.aggregator_id, s.device_model, s.firmware, s.esim_vendor) for s in attrs(pop, name)
        }

    assert cohort("esim_defect") == {("nova", "Galaxy A56 5G", "A566BXXS6CZK2", "B")}
    assert cohort("esim_sibling_1") == {("nova", "Galaxy A56 5G", "A566BXXS6CZK2", "A")}
    assert cohort("esim_sibling_2") == {("nova", "Galaxy A56 5G", "A566BXXS6CZJ1", "B")}
    sib3 = attrs(pop, "esim_sibling_3")
    assert {s.aggregator_id for s in sib3} == {"nova"}
    assert {s.esim_vendor for s in sib3} == {"B"}
    assert "Galaxy A56 5G" not in {s.device_model for s in sib3}
    sib4 = attrs(pop, "esim_sibling_4")
    assert Counter(s.aggregator_id for s in sib4) == {"rawabi": 300, "sahab": 300}
    assert {s.esim_vendor for s in sib4} == {"A"}
    assert "Galaxy A56 5G" not in {s.device_model for s in sib4}
    assert "Data-XL" not in {s.plan_family for s in sib4}


def test_silent_cohort_attributes(pop: Population) -> None:
    silent = attrs(pop, "silent")
    assert {(s.aggregator_id, s.plan_family) for s in silent} == {("rawabi", "Data-XL")}
    assert Counter(s.apn_profile for s in silent) == {"apn-v14": 430, "apn-v13": 1_170}
    assert len(pop.silent_ids) == 412
    assert {pop.subscriber(s).apn_profile for s in pop.silent_ids} == {"apn-v14"}


def test_apn_v14_and_rawabi_data_xl_exist_only_in_the_silent_cohort(pop: Population) -> None:
    silent = set(pop.sets["silent"])
    for s in pop.subscribers:
        if s.apn_profile == "apn-v14" or (
            s.aggregator_id == "rawabi" and s.plan_family == "Data-XL"
        ):
            assert s.subscriber_id in silent


def test_payment_and_control_sets(pop: Population) -> None:
    assert {(s.aggregator_id, s.payment_route) for s in attrs(pop, "payment_b")} == {
        ("sahab", "Card · PSP-2")
    }
    assert {s.payment_route for s in attrs(pop, "payment_a")} == {"mada · PSP-1"}
    assert {s.payment_route for s in attrs(pop, "payment_c")} == {"Apple Pay · PSP-1"}
    route_b = {s.subscriber_id for s in pop.subscribers if s.payment_route == "Card · PSP-2"}
    assert route_b == set(pop.sets["payment_b"])
    control = attrs(pop, "control_esim")
    assert {(s.aggregator_id, s.device_model, s.esim_vendor) for s in control} == {
        ("nova", "Galaxy S25", "A")
    }
    control_pay = attrs(pop, "control_payment")
    assert {s.aggregator_id for s in control_pay} == {"sahab"}
    assert Counter(s.payment_route for s in control_pay) == {
        "mada · PSP-1": 100,
        "Apple Pay · PSP-1": 100,
    }


def test_defect_model_only_in_the_three_defect_cohorts(pop: Population) -> None:
    defect_sets = set(pop.sets["esim_defect"]) | set(pop.sets["esim_sibling_1"])
    defect_sets |= set(pop.sets["esim_sibling_2"])
    defect_phones = {s.subscriber_id for s in pop.subscribers if s.device_model == "Galaxy A56 5G"}
    assert defect_phones == defect_sets


def test_background_pool(pop: Population) -> None:
    bg = attrs(pop, "background")
    assert Counter(s.aggregator_id for s in bg) == {"nova": 917, "rawabi": 2_100, "sahab": 2_343}
    assert all(s.device_model != "Galaxy A56 5G" for s in bg)
    assert all(s.apn_profile != "apn-v14" for s in bg)
    assert all(s.payment_route != "Card · PSP-2" for s in bg)
    assert not any(s.aggregator_id == "rawabi" and s.plan_family == "Data-XL" for s in bg)


def test_healthy_seven_day_summary(pop: Population) -> None:
    for s in pop.subscribers:
        assert 5 <= s.attach_days_7d <= 7
        assert 20 <= s.sessions_7d <= 300
        assert s.last_session_ago_ms < DAY
        assert s.charged_ago_ms <= 30 * DAY
        assert s.line_age_ms >= 30 * DAY


def test_cells_are_healthy(pop: Population) -> None:
    assert len(pop.cells) == 20
    for cell in pop.cells.values():
        assert 0.008 <= cell.failure_rate <= 0.014
        assert 400 <= cell.sessions_per_hour <= 900
        assert cell_ratio(cell.cell_id, pop.cells) <= 1.3


def by_type(events: list[SentinelEvent], kind: str) -> list[SentinelEvent]:
    return [e for e in events if e.type == kind]


def test_injected_events_pass_the_ingest_guardrails(pop: Population) -> None:
    for defect in ("payment", "esim", "silent", "control"):
        for e in inject_events(pop, defect, T):
            SentinelEvent.model_validate(dump(e))


def test_payment_inject(pop: Population) -> None:
    events = inject_events(pop, "payment", T)
    deploy = by_type(events, "deploy.completed")
    assert len(deploy) == 1
    assert deploy[0].ts == T - 12 * MIN
    assert deploy[0].payload["changeId"] == "dep_soob_orders_412"
    assert deploy[0].payload["scopeDim"] == "paymentRoute"
    assert deploy[0].payload["scopeValue"] == "Card · PSP-2"
    captures = by_type(events, "payment.captured")
    route_b = [e for e in captures if e.payment_route == "Card · PSP-2"]
    assert len(route_b) == 37
    assert min(e.ts for e in route_b) == T - 10 * MIN
    assert max(e.ts for e in route_b) == T - 70_000
    assert min(e.ts for e in route_b) - deploy[0].ts == 120_000
    orders = {e.order_id: e.ts for e in by_type(events, "order.created")}
    assert not any(e.order_id in orders for e in route_b)
    controls = [e for e in captures if e.payment_route != "Card · PSP-2"]
    assert Counter(e.payment_route for e in controls) == {
        "mada · PSP-1": 68,
        "Apple Pay · PSP-1": 52,
    }
    for e in controls:
        assert 1_000 <= orders[e.order_id] - e.ts <= 5_000
    assert all(e.ts <= T for e in events)


def test_esim_inject(pop: Population) -> None:
    events = inject_events(pop, "esim", T)
    change = by_type(events, "config.changed")
    assert len(change) == 1
    assert change[0].ts == T - 2 * HOUR
    assert change[0].payload["changeId"] == "NM-CHG-0877"
    assert change[0].payload["owner"] == "nova"
    codes = by_type(events, "esim.code_issued")
    assert len(codes) == 4_183
    first = min(codes, key=lambda e: e.ts)
    assert first.ts == T - (HOUR + 55 * MIN)
    assert first.subscriber_id in pop.esim_failing
    assert first.ts - change[0].ts == 300_000
    assert max(e.ts for e in codes) == T - 11 * MIN
    completed = {e.order_id: e.ts for e in by_type(events, "esim.download_completed")}
    enabled = {e.order_id: e.ts for e in by_type(events, "line.enabled")}
    first_failed: Counter[str] = Counter()
    failed_orders = {e.order_id for e in by_type(events, "esim.download_failed")}
    for code in codes:
        if code.subscriber_id in pop.esim_failing:
            assert code.order_id not in completed
            continue
        assert completed[code.order_id] - code.ts < 600_000
        assert 30_000 <= enabled[code.order_id] - completed[code.order_id] <= 90_000
        if code.order_id in failed_orders:
            first_failed[pop.set_of(str(code.subscriber_id))] += 1
    assert first_failed == {
        "esim_sibling_1": 8,
        "esim_sibling_2": 7,
        "esim_sibling_3": 22,
        "esim_sibling_4": 12,
    }
    failing_codes = [c for c in codes if c.subscriber_id in pop.esim_failing]
    assert len(failing_codes) == 312
    assert all(c.order_id in failed_orders for c in failing_codes)
    assert all(e.ts <= T for e in events)


def test_silent_inject(pop: Population) -> None:
    events = inject_events(pop, "silent", T)
    rollups = by_type(events, "usage.rollup")
    assert len(rollups) == 1_600
    assert {e.ts for e in rollups} == {T}
    assert {e.payload["windowStart"] for e in rollups} == {T - 7 * DAY}
    silent = [e for e in rollups if e.payload["sessions7d"] == 0]
    assert {e.subscriber_id for e in silent} == set(pop.silent_ids)
    assert all(int(e.payload["attachDays7d"]) >= 1 for e in silent)
    charges = by_type(events, "charge.applied")
    assert len(charges) == 1_600
    assert all(T - 7 * DAY < e.ts < T for e in charges)


def test_control_inject(pop: Population) -> None:
    events = inject_events(pop, "control", T)
    codes = by_type(events, "esim.code_issued")
    assert len(codes) == 500
    assert len(by_type(events, "esim.download_failed")) == 10
    completed = {e.order_id: e.ts for e in by_type(events, "esim.download_completed")}
    assert all(completed[c.order_id] - c.ts < 600_000 for c in codes)
    captures = by_type(events, "payment.captured")
    orders = {e.order_id for e in by_type(events, "order.created")}
    assert len(captures) == 200
    assert all(c.order_id in orders for c in captures)


def test_inject_is_deterministic(pop: Population) -> None:
    assert inject_events(pop, "esim", T) == inject_events(pop, "esim", T)


def test_outcome_plan(pop: Population) -> None:
    def attempts(ids: tuple[str, ...]) -> Counter:
        return Counter(pop.outcomes[s] for s in ids)

    assert attempts(pop.esim_failing) == {1: 304, 2: 5, None: 3}
    assert attempts(pop.silent_ids) == {1: 400, 2: 5, None: 7}
    assert attempts(pop.sets["payment_b"]) == {1: 37}
    assert all(600 <= pop.verify_delay_ms[s] <= 2_000 for s in pop.outcomes)


def test_outcome_events_follow_the_plan(pop: Population) -> None:
    first_try = next(s for s in pop.esim_failing if pop.outcomes[s] == 1)
    never = next(s for s in pop.esim_failing if pop.outcomes[s] is None)
    sub = pop.subscriber(first_try)
    events = outcome_events(pop, "PB-03", sub.subscriber_id, "SB-20001", 1_000, 1)
    assert [e.type for e in events] == ["esim.download_completed", "line.enabled"]
    assert events[0].ts == 1_000 + pop.verify_delay_ms[first_try]
    assert 30_000 <= events[1].ts - events[0].ts <= 90_000
    assert outcome_events(pop, "PB-03", never, "SB-1", 1_000, 1) == []
    assert outcome_events(pop, "PB-03", never, "SB-1", 1_000, 2) == []
    credit = outcome_events(pop, "PB-08", never, None, 1_000, 1)
    assert [e.type for e in credit] == ["credit.issued"]


def test_background_batch_is_healthy_and_only_from_the_pool(pop: Population) -> None:
    pool = set(pop.sets["background"])
    events = background_batch(pop, 7, T, flows=40)
    assert events == background_batch(pop, 7, T, flows=40)
    assert all(e.event_id.startswith("bg-") for e in events)
    assert all(e.subscriber_id in pool for e in events)
    started = [e for e in events if e.ts <= T]
    assert started and all(T - 500 < e.ts <= T for e in started)
    for e in events:
        SentinelEvent.model_validate(dump(e))


def test_deploy_version_is_dated_in_riyadh_from_the_inject_time() -> None:
    # 2026-12-08 22:30 UTC is already the 9th in Riyadh.
    late = int(datetime(2026, 12, 8, 22, 30, tzinfo=UTC).timestamp() * 1000)
    assert deploy_version(late) == "2026.12.09-r3"
    morning = int(datetime(2026, 12, 8, 6, 0, tzinfo=UTC).timestamp() * 1000)
    assert deploy_version(morning) == "2026.12.08-r3"


def test_payment_deploy_names_the_release_and_build(pop: Population) -> None:
    [deploy] = by_type(inject_events(pop, "payment", T), "deploy.completed")
    assert deploy.payload["summaryEn"] == f"soob-orders {deploy_version(T)} (build 4127) deployed"
    assert "2026.12.09-1" not in str(deploy.payload)
