import unicodedata
from datetime import datetime

import pytest

from app.domain.types import Localized
from app.sentinel.engine import SentinelEngine
from app.sentinel.notifications import (
    LRI,
    PDI,
    RIYADH,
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
    assert late == Localized(en="1:30 AM tomorrow", ar="الساعة 1:30 ص بكرة")
    morning = eta(at_riyadh(8, 0), response_hours("aggregator", "nova"))
    assert morning == Localized(en="12:00 PM today", ar="الساعة 12:00 م اليوم")
    assert eta(at_riyadh(13, 0), 4) == Localized(en="5:00 PM today", ar="الساعة 5:00 م اليوم")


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
    assert template_for("INV-01", ("PB-01",)) == "order"
    assert template_for("INV-04", ("PB-03",)) == "esim"
    assert template_for("SIL-01", ("PB-04", "PB-08")) == "data_credit"
    assert template_for("INV-02", ("PB-05",)) == "service"


def test_arabic_wraps_the_line_and_keeps_numbers_plain() -> None:
    text = render("data_credit", "fixed", "+966 5• ••• ••31", eta(at_riyadh(9, 0), 6))
    assert f"{LRI}••31{PDI}" in text.ar
    assert "20 ريال" in text.ar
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
            text = message(pc, kind, ("PB-03",), clock(), "aggregator", "nova")
            for lang_text in (text.ar, text.en):
                assert line_suffix(pc.msisdn_masked) in lang_text
                forbidden = ["pc_", "inc_", "PB-", "SB-", pc.subscriber_id, pc.id]
                forbidden += ["Nova", "نوفا", "vendor", "Pixel", "A15", "+966", "SM-DP"]
                for token in forbidden:
                    assert token not in lang_text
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
    shown = preview(mine, ("PB-01",), "soob", None, clock(), 123)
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
    shown = preview(mine, ("PB-01",), "soob", None, at_riyadh(11, 0), None, fixing_at=sent_at)
    assert "12:00 PM today" in shown.fixing.en
