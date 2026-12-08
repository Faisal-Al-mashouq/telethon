import unicodedata
from datetime import datetime

import pytest

from app.domain.types import Localized
from app.sentinel.engine import SentinelEngine
from app.sentinel.models import ActionRecord
from app.sentinel.notifications import (
    EN_DASH,
    LRI,
    PDI,
    RIYADH,
    TEMPLATES,
    brand,
    credited,
    eta,
    line_suffix,
    message,
    preview,
    render,
    response_hours,
    template_for,
)
from tests.sentinel.conftest import FakeClock, tick_until


def at_riyadh(hour: int, minute: int) -> int:
    return int(datetime(2026, 12, 9, hour, minute, tzinfo=RIYADH).timestamp() * 1000)


def first_strong(text: str) -> str:
    """'R' (left-to-right), 'AL' (Arabic) for the first character with a strong direction."""
    for char in text:
        kind = unicodedata.bidirectional(char)
        if kind in ("L", "R", "AL"):
            return kind
    return ""


def test_line_suffix_keeps_only_the_last_two_digits() -> None:
    assert line_suffix("+966 5• ••• ••31") == "••31"


def test_eta_crosses_midnight_in_riyadh() -> None:
    late = eta(at_riyadh(21, 30), response_hours("aggregator", "nova"))
    assert late == Localized(en="1:30 AM tomorrow", ar="الساعة 1:30 ص غدًا")
    morning = eta(at_riyadh(8, 0), response_hours("aggregator", "nova"))
    assert morning == Localized(en="12:00 PM today", ar="الساعة 12:00 م اليوم")
    assert eta(at_riyadh(13, 0), 4) == Localized(en="5:00 PM today", ar="الساعة 5:00 م اليوم")


def test_eta_rounds_up_to_the_next_half_hour() -> None:
    assert eta(at_riyadh(13, 30), 4).en == "5:30 PM today"
    assert eta(at_riyadh(13, 1), 4).en == "5:30 PM today"
    assert eta(at_riyadh(13, 31), 4).en == "6:00 PM today"
    assert eta(at_riyadh(23, 45), 0).ar == "الساعة 12:00 ص غدًا"


def test_messages_are_signed_by_the_lines_own_brand() -> None:
    when = eta(at_riyadh(9, 0), 4)
    nova = render("esim", "fixed", "+966 5• ••• ••31", when, aggregator_id="nova")
    assert nova.ar == (
        f"عميلنا العزيز، تعذّر تنزيل الشريحة الإلكترونية للرقم المنتهي بـ {LRI}••31{PDI}، "
        "وقد أعدنا إرسالها وتم تثبيتها. لا يلزمك أي إجراء. نوفا موبايل"
    )
    assert nova.en.endswith(f"There's nothing you need to do. {EN_DASH} Nova Mobile")
    assert render("order", "fixed", "+966 5• ••• ••31", when, aggregator_id="sahab").ar.endswith(
        "سحاب للاتصالات"
    )
    assert render("service", "fixed", "+966 5• ••• ••31", when).en.endswith("Soob")
    assert brand("rawabi") == ("RawabiConnect", "Rawabi Connect", "روابي كونكت")


def test_arabic_messages_are_formal_and_never_dialect() -> None:
    when = eta(at_riyadh(9, 0), 4)
    for template, kind in TEMPLATES:
        text = render(template, kind, "+966 5• ••• ••31", when, aggregator_id="nova").ar
        assert text.startswith("عميلنا العزيز، ")
        for dialect in ("بس ", "ما يحتاج", "نشتغل", "الحين", "بكرة", "ريال"):
            assert dialect not in text


@pytest.mark.parametrize(
    ("owner", "aggregator", "hours"),
    [
        ("aggregator", "nova", 4),
        ("aggregator", "rawabi", 6),
        ("aggregator", "sahab", 8),
        ("soob", None, 4),
        ("unknown", None, 8),
        ("operator", None, 8),
    ],
)
def test_response_hours_per_owner(owner: str, aggregator: str | None, hours: int) -> None:
    assert response_hours(owner, aggregator) == hours


def test_templates_per_rule() -> None:
    assert template_for("INV-01", credited=False) == "order"
    assert template_for("INV-04", credited=False) == "esim"
    assert template_for("SIL-01", credited=True) == "data_credit"
    assert template_for("SIL-01", credited=False) == "data"
    assert template_for("INV-02", credited=False) == "service"


def test_plain_data_templates_never_mention_a_credit() -> None:
    for kind in ("fixed", "fixing"):
        text = render("data", kind, "+966 5• ••• ••31", eta(at_riyadh(9, 0), 6))
        assert "SAR" not in text.en and "balance" not in text.en
        assert "ر.س" not in text.ar and "رصيد" not in text.ar
        assert f"{LRI}••31{PDI}" in text.ar


def test_credit_counts_only_once_it_ran_and_for_fixed_once_it_verified(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.inject("silent", clock())
    engine.tick(clock.advance(500))
    pc = next(iter(engine.precases.values()))
    assert not credited(pc, "fixing") and not credited(pc, "fixed")
    assert "SAR" not in message(pc, "fixing", clock(), "aggregator", "sahab").en
    pc.actions.append(
        ActionRecord(playbook_id="PB-08", attempt=1, key="k", at=clock(), by="x", result="ok")
    )
    assert credited(pc, "fixing") and not credited(pc, "fixed")
    assert "SAR 20" in message(pc, "fixing", clock(), "aggregator", "sahab").en
    assert "SAR" not in message(pc, "fixed", clock(), "aggregator", "sahab").en
    pc.actions[0] = pc.actions[0].model_copy(update={"verified_at": clock()})
    assert credited(pc, "fixed")
    assert "20 ر.س" in message(pc, "fixed", clock(), "aggregator", "sahab").ar


def test_full_silent_run_credits_every_fixed_message(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.inject("silent", clock())
    engine.tick(clock.advance(500))
    record = next(iter(engine.incidents.values()))
    assert record.id is not None
    assert record.notifications is not None
    assert "SAR 20" in record.notifications.fixed.en  # the plan will credit everyone
    engine.approve(record.id, "layla", clock())
    tick_until(engine, clock, 15_000)
    for pc in engine.precases.values():
        assert pc.notified is not None
        assert credited(pc, pc.notified)
    sent = [e.payload for e in engine._buffer if e.type == "notify.sent"]
    assert len(sent) == 412
    assert {p["template"] for p in sent} == {"data_credit"}  # decided when each was sent
    assert "SAR 20" in record.notifications.fixed.en
    assert "SAR 20" in record.notifications.fixing.en


def test_kill_switch_on_the_credit_never_claims_a_credit_that_did_not_run(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.inject("silent", clock())
    engine.tick(clock.advance(500))
    record = next(iter(engine.incidents.values()))
    assert record.id is not None
    engine.approve(record.id, "layla", clock())
    engine.tick(clock.advance(500))  # the first batch runs PB-04 and PB-08
    engine.set_playbook("PB-08", False, clock())
    tick_until(engine, clock, 15_000)
    killed = [pc for pc in engine.precases.values() if pc.escalation_reason == "kill_switch"]
    assert killed
    for pc in killed:
        assert pc.actions == [] and pc.notified == "fixing"
        text = message(pc, "fixing", clock(), "aggregator", "sahab")
        assert "SAR 20" not in text.en and "20 ر.س" not in text.ar
    assert record.notifications is not None
    assert "SAR 20" not in record.notifications.fixing.en
    assert "20 ر.س" not in record.notifications.fixing.ar
    assert "SAR 20" in record.notifications.fixed.en  # the first batch did get its credit


def test_arabic_wraps_the_line_and_keeps_numbers_plain() -> None:
    text = render("data_credit", "fixed", "+966 5• ••• ••31", eta(at_riyadh(9, 0), 6))
    assert f"{LRI}••31{PDI}" in text.ar
    assert "20 ر.س" in text.ar
    assert "SAR 20" in text.en
    assert "••31" in text.en and LRI not in text.en


def test_t9_arabic_notification_is_rtl_masked_without_internal_ids(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.inject("esim", clock())
    engine.tick(clock.advance(500))
    record = next(iter(engine.incidents.values()))
    assert record.id is not None
    engine.approve(record.id, "layla", clock())
    tick_until(engine, clock, 15_000)
    escalated = [pc for pc in engine.precases.values() if pc.status == "escalated"]
    assert escalated
    for pc in [*escalated, *list(engine.precases.values())[:20]]:
        for kind in ("fixed", "fixing"):
            text = message(pc, kind, clock(), "aggregator", "nova")
            for lang_text in (text.ar, text.en):
                assert line_suffix(pc.msisdn_masked) in lang_text
                forbidden = ["pc_", "inc_", "PB-", "SB-", pc.subscriber_id, pc.id]
                forbidden += ["vendor", "pool", "Galaxy", "A566", "+966", "SM-DP", "Sentinel"]
                for token in forbidden:
                    assert token not in lang_text
            # Nova appears only as the sign-off: the brand on the customer's own line.
            assert text.en.endswith(f"{EN_DASH} Nova Mobile") and text.en.count("Nova") == 1
            assert text.ar.endswith("نوفا موبايل") and text.ar.count("نوفا") == 1
            assert first_strong(text.ar) == "AL"
            assert first_strong(text.en) == "L"
    order = engine.precase_order.get(escalated[0].id)
    assert order is None or order not in str(record.notifications)


def test_preview_renders_the_first_precase_and_counts_what_was_sent(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.inject("payment", clock())
    tick_until(engine, clock, 5_000)
    record = next(iter(engine.incidents.values()))
    mine = [engine.precases[p] for p in record.precase_ids]
    shown = preview(mine, False, "soob", None, clock(), 123)
    assert shown.sender == "SahabTelecom"  # the planted payment lines are all Sahab's
    assert line_suffix(mine[0].msisdn_masked) in shown.fixed.en
    assert shown.sent.fixed == 37 and shown.sent.fixing == 0
    assert sum(shown.by_language.values()) == 37
    assert shown.last_sent_at == 123
    assert record.notifications is not None
    assert record.notifications.sent.fixed == 37
    assert record.notifications.last_sent_at is not None
    assert engine.notifications_sent == 37
    sent = [line for line in engine.ticker(200) if line.type == "notify.sent"]
    assert len(sent) == 37


def test_sent_counts_are_split_by_language_per_message(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.inject("esim", clock())
    engine.tick(clock.advance(500))
    record = next(iter(engine.incidents.values()))
    assert record.id is not None
    before = record.notifications
    assert before is not None
    assert before.sent_by_language.fixed == {} and before.sent_by_language.fixing == {}
    engine.approve(record.id, "layla", clock())
    tick_until(engine, clock, 15_000)
    shown = record.notifications
    assert shown is not None and shown.sent.fixed > 0 and shown.sent.fixing > 0
    mine = [engine.precases[p] for p in record.precase_ids]
    for kind in ("fixed", "fixing"):
        split = getattr(shown.sent_by_language, kind)
        assert sum(split.values()) == getattr(shown.sent, kind)
        for lang in ("en", "ar"):
            got = sum(1 for pc in mine if pc.notified == kind and pc.language == lang)
            assert split.get(lang, 0) == got
            assert split.get(lang, 0) <= shown.by_language.get(lang, 0)


def test_fixed_preview_never_names_a_line_handed_to_a_person(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.inject("esim", clock())
    engine.tick(clock.advance(500))
    record = next(iter(engine.incidents.values()))
    assert record.id is not None
    engine.approve(record.id, "layla", clock())
    tick_until(engine, clock, 15_000)
    mine = [engine.precases[p] for p in record.precase_ids]
    escalated = {line_suffix(pc.msisdn_masked) for pc in mine if pc.status == "escalated"}
    assert len(escalated) == 3
    assert record.notifications is not None
    shown = record.notifications.fixed.en
    assert not any(f"ending {s} " in shown for s in escalated)


def test_sent_honest_eta_stays_put_as_time_passes(engine: SentinelEngine, clock: FakeClock) -> None:
    engine.inject("esim", clock())
    engine.tick(clock.advance(500))
    record = next(iter(engine.incidents.values()))
    assert record.id is not None
    engine.approve(record.id, "layla", clock())
    tick_until(engine, clock, 15_000)
    assert record.notifications is not None and record.notifications.sent.fixing > 0
    sent_text = record.notifications.fixing
    tick_until(engine, clock, 2 * 60 * 60 * 1000, step=60_000)
    assert record.notifications.fixing == sent_text


def test_preview_uses_the_time_the_first_fixing_message_went(
    engine: SentinelEngine, clock: FakeClock
) -> None:
    engine.inject("payment", clock())
    tick_until(engine, clock, 5_000)
    record = next(iter(engine.incidents.values()))
    mine = [engine.precases[p] for p in record.precase_ids]
    sent_at = at_riyadh(8, 0)
    shown = preview(mine, False, "soob", None, at_riyadh(11, 0), None, fixing_at=sent_at)
    assert "12:00 PM today" in shown.fixing.en
