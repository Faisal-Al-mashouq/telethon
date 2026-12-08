from app.sentinel.generator import DAY, Population
from app.sentinel.journeys import (
    Journey,
    apply,
    journey_from_event,
    journey_from_template,
)
from app.sentinel.models import EventType
from tests.sentinel.conftest import T0, ev


def test_journey_from_template_is_healthy_and_times_are_relative_to_reset(
    pop: Population,
) -> None:
    template = pop.subscriber(pop.sets["silent"][0])
    journey = journey_from_template(template, T0)
    assert journey.subscriber_id == template.subscriber_id
    assert journey.cohort.plan_family == "Data-XL"
    assert journey.cohort.apn_profile == "apn-v14"
    assert journey.line_since == T0 - template.line_age_ms
    assert journey.bundle_active
    assert journey.sessions_7d >= 20
    assert journey.state == "active"


def test_state_follows_the_journey_steps(journey: Journey) -> None:
    steps: list[tuple[EventType, str]] = [
        ("payment.captured", "paid"),
        ("order.created", "ordered"),
        ("esim.code_issued", "esim_issued"),
        ("esim.download_completed", "esim_downloaded"),
        ("line.enabled", "line_enabled"),
        ("session.started", "active"),
    ]
    for kind, state in steps:
        apply(ev(kind, T0 + 1, journey), journey, T0 + 1)
        assert journey.state == state
        assert journey.state_entered_at == T0 + 1


def test_failures_count_per_step_and_keep_their_event_ids(journey: Journey) -> None:
    for k in range(4):
        apply(ev("esim.download_failed", T0 + k, journey, f"f{k}"), journey, T0)
    apply(ev("session.failed", T0, journey), journey, T0)
    assert journey.step_failures == {"esim.download": 4, "session": 1}
    assert [e[1] for e in journey.failure_events] == ["f2", "f3", "t-session.failed-1765267200000"]


def test_apn_rejection_is_remembered(journey: Journey) -> None:
    apply(ev("session.rejected", T0 + 5, journey, cause="apn"), journey, T0)
    assert journey.last_apn_reject_at == T0 + 5
    apply(ev("session.rejected", T0 + 9, journey, cause="auth"), journey, T0)
    assert journey.last_apn_reject_at == T0 + 5


def test_usage_rollup_replaces_the_seven_day_summary(journey: Journey) -> None:
    rollup = ev(
        "usage.rollup", T0, journey, "r1", sessions7d=0, attachDays7d=3, windowStart=T0 - 7 * DAY
    )
    apply(rollup, journey, T0 + 40)
    assert (journey.sessions_7d, journey.attach_days_7d) == (0, 3)
    assert journey.rollup_at == T0
    assert journey.rollup_window_start == T0 - 7 * DAY
    assert journey.rollup_ingested_at == T0 + 40
    assert journey.rollup_event_id == "r1"


def test_charges_credits_and_contacts(journey: Journey) -> None:
    journey.bundle_active = False
    apply(ev("charge.applied", T0 + 1, journey, amountSar=99), journey, T0)
    assert journey.bundle_active
    assert journey.charged_at == T0 + 1
    apply(ev("credit.issued", T0 + 2, journey, amountSar=20), journey, T0)
    assert journey.credits_sar == 20
    assert not journey.contacted_since(T0)
    apply(ev("contact.inbound", T0 + 3, journey), journey, T0)
    apply(ev("ticket.opened", T0 + 4, journey), journey, T0)
    assert journey.contacts == 2
    assert journey.contacted_since(T0 + 4)
    assert not journey.contacted_since(T0 + 5)


def test_a_session_keeps_the_newest_time(journey: Journey) -> None:
    apply(ev("session.started", T0 + 10, journey), journey, T0)
    apply(ev("session.started", T0 + 5, journey), journey, T0)
    assert journey.last_session_at == T0 + 10


def test_journey_from_an_unknown_subscribers_event(journey: Journey) -> None:
    event = ev("payment.captured", T0, journey)
    fresh = journey_from_event(event)
    assert fresh.subscriber_id == journey.subscriber_id
    assert fresh.payment_route == journey.payment_route
    assert fresh.cohort.device_model == journey.cohort.device_model
    assert not fresh.bundle_active


def test_a_session_after_a_silent_rollup_ends_the_silence(journey: Journey) -> None:
    rollup = ev("usage.rollup", T0, journey, "r1", sessions7d=0, attachDays7d=3, windowStart=T0)
    apply(rollup, journey, T0)
    apply(ev("session.started", T0 + 1_000, journey), journey, T0 + 1_000)
    assert journey.sessions_7d == 1
