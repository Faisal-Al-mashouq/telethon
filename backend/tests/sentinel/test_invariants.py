import pytest

from app.sentinel.invariants import (
    RULES,
    ExpectationBook,
    cohort_key,
    cohort_of,
    due_violations,
)
from app.sentinel.journeys import Journey
from app.sentinel.models import RuleId
from tests.sentinel.conftest import T0, ev


def test_registry_windows_severities_and_owners() -> None:
    expected: dict[RuleId, tuple[int, int, str, tuple[str, ...]]] = {
        "INV-01": (60_000, 3, "soob", ("PB-01",)),
        "INV-02": (300_000, 3, "aggregator", ("PB-05",)),
        "INV-04": (600_000, 3, "aggregator", ("PB-03",)),
        "INV-05": (120_000, 3, "aggregator", ("PB-05",)),
        "SIL-01": (7 * 86_400_000, 2, "aggregator", ("PB-04", "PB-08")),
    }
    for rule_id, (window, severity, owner, playbooks) in expected.items():
        rule = RULES[rule_id]
        assert (rule.window_ms, rule.severity, rule.step_owner, rule.playbooks) == (
            window,
            severity,
            owner,
            playbooks,
        )
    assert not RULES["COH-01"].opens_precases
    assert not RULES["INV-01"].radio


def test_cohort_keys(journey: Journey) -> None:
    journey.cohort = journey.cohort.__class__(
        "Galaxy A56 5G", "A566BXXS6CZK2", "B", "Data-XL", "Riyadh", "apn-v14"
    )
    journey.payment_route = "Card · PSP-2"
    assert cohort_key(RULES["INV-01"], cohort_of(RULES["INV-01"], journey)) == "Card · PSP-2"
    inv04 = cohort_of(RULES["INV-04"], journey)
    assert inv04 == {"deviceModel": "Galaxy A56 5G", "firmware": "A566BXXS6CZK2", "esimVendor": "B"}
    assert cohort_key(RULES["INV-04"], inv04) == "Galaxy A56 5G|A566BXXS6CZK2|poolB"
    assert cohort_key(RULES["SIL-01"], cohort_of(RULES["SIL-01"], journey)) == "Data-XL|apn-v14"


def test_the_event_value_wins_over_the_journey(journey: Journey) -> None:
    event = ev("payment.captured", T0, journey)
    event.payment_route = "Apple Pay · PSP-1"
    assert cohort_of(RULES["INV-01"], journey, event) == {"paymentRoute": "Apple Pay · PSP-1"}


def test_inv01_capture_without_order_is_due_after_60_s(journey: Journey) -> None:
    book = ExpectationBook()
    book.on_event(ev("payment.captured", T0, journey, "p1", "SB-1"), journey, T0)
    assert due_violations(book, T0 + 59_999) == []
    [violation] = due_violations(book, T0 + 60_000)
    assert violation.rule_id == "INV-01"
    assert violation.trigger_event_id == "p1"
    assert violation.first_event_at == T0
    assert violation.overdue_at == violation.breach_at == T0 + 60_000
    assert violation.subscriber_id == journey.subscriber_id
    assert due_violations(book, T0 + 120_000) == []
    assert len(book) == 0


def test_the_follow_up_satisfies_by_order_id(journey: Journey) -> None:
    book = ExpectationBook()
    book.on_event(ev("payment.captured", T0, journey, "p1", "SB-1"), journey, T0)
    book.on_event(ev("payment.captured", T0, journey, "p2", "SB-2"), journey, T0)
    book.on_event(ev("order.created", T0 + 3_000, journey, "o1", "SB-1"), journey, T0)
    assert [v.trigger_event_id for v in due_violations(book, T0 + 60_000)] == ["p2"]


def test_without_an_order_id_the_subscriber_matches(journey: Journey) -> None:
    book = ExpectationBook()
    book.on_event(ev("esim.code_issued", T0, journey, "c1"), journey, T0)
    book.on_event(ev("esim.download_completed", T0 + 50_000, journey, "d1"), journey, T0)
    book.on_event(ev("line.enabled", T0 + 90_000, journey, "l1"), journey, T0)
    assert due_violations(book, T0 + 600_000) == []


def test_a_replayed_trigger_breaches_at_ingest_time(journey: Journey) -> None:
    """Back-dated: the window passed before Sentinel saw the trigger (DESIGN §4.1)."""
    book = ExpectationBook()
    ingested = T0 + 10 * 60_000
    book.on_event(ev("payment.captured", T0, journey, "p1", "SB-1"), journey, ingested)
    [violation] = due_violations(book, ingested)
    assert violation.overdue_at == T0 + 60_000
    assert violation.breach_at == ingested


@pytest.mark.parametrize(
    ("trigger", "follow_up", "rule_id", "window"),
    [
        ("esim.code_issued", "esim.download_completed", "INV-04", 600_000),
        ("esim.download_completed", "line.enabled", "INV-05", 120_000),
        ("order.completed", "provisioning.completed", "INV-02", 300_000),
    ],
)
def test_other_invariants(
    journey: Journey, trigger: str, follow_up: str, rule_id: str, window: int
) -> None:
    book = ExpectationBook()
    book.on_event(ev(trigger, T0, journey, "a", "SB-1"), journey, T0)  # ty: ignore[invalid-argument-type]
    book.on_event(ev(trigger, T0, journey, "b", "SB-2"), journey, T0)  # ty: ignore[invalid-argument-type]
    book.on_event(ev(follow_up, T0 + 1_000, journey, "c", "SB-1"), journey, T0)  # ty: ignore[invalid-argument-type]
    violations = [v for v in due_violations(book, T0 + window) if v.rule_id == rule_id]
    assert [v.trigger_event_id for v in violations] == ["b"]


def test_heap_returns_oldest_breach_first(journey: Journey) -> None:
    book = ExpectationBook()
    book.on_event(ev("esim.code_issued", T0, journey, "late", "SB-1"), journey, T0)
    book.on_event(ev("payment.captured", T0, journey, "early", "SB-2"), journey, T0)
    order = [v.trigger_event_id for v in due_violations(book, T0 + 600_000)]
    assert order == ["early", "late"]
