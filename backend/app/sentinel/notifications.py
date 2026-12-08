"""Customer messages (docs/sentinel/DESIGN.md §8).

One message per pre-case when it closes: `fixed` after a passed verify, `fixing` with an honest ETA
when it escalates. The customer's stored language; both languages for the preview. The line is
"the line ending ••31" (the last two digits of the masked MSISDN). No order id, pre-case,
incident or playbook id, hash, vendor, cohort or aggregator name ever reaches a customer.

Saudi time without a tz database: Windows has none and `tzdata` is not a dependency, so
`zoneinfo` would raise on the demo laptop. Saudi Arabia has no DST, so a fixed +03:00 is exact.
"""

from collections import Counter
from datetime import UTC, datetime, timedelta, timezone
from typing import Literal

from app.domain.types import Locale, Localized
from app.sentinel.models import NotificationPreview, PreCase, RuleId, SentCounts

RIYADH = timezone(timedelta(hours=3), "AST")
LRI, PDI = "⁦", "⁩"  # left-to-right isolate, pop directional isolate
HOUR_MS = 3_600_000
# How long each owner takes to fix what Sentinel hands them (the honest ETA).
RESPONSE_HOURS: dict[str, int] = {"nova": 4, "rawabi": 6, "sahab": 8, "soob": 4}
DEFAULT_RESPONSE_HOURS = 8

Kind = Literal["fixed", "fixing"]
Template = Literal["order", "esim", "data_credit", "service"]

TEMPLATES: dict[tuple[Template, Kind], tuple[str, str]] = {
    ("order", "fixed"): (
        "Your payment for the line ending {line} went through, but your order didn't open. "
        "We spotted it and fixed it, and your order is now active. There's nothing you need to do.",
        "دفعتك للرقم المنتهي بـ {line} وصلت، بس طلبك ما انفتح. انتبهنا للمشكلة وصلّحناها، "
        "وطلبك الحين مفعّل. ما يحتاج تسوي أي شي.",
    ),
    ("order", "fixing"): (
        "Your payment for the line ending {line} went through, but your order hasn't opened yet. "
        "We're fixing it and expect it to be ready by {eta}. You won't be charged twice.",
        "دفعتك للرقم المنتهي بـ {line} وصلت، بس طلبك للحين ما انفتح. نشتغل على حلها ونتوقع "
        "يجهز قبل {eta}، وما راح ينخصم منك مرة ثانية.",
    ),
    ("esim", "fixed"): (
        "Your eSIM for the line ending {line} couldn't download. We've sent the profile again "
        "and it's now installed on your phone. There's nothing you need to do.",
        "شريحتك الإلكترونية للرقم المنتهي بـ {line} ما كانت تنزل. أرسلنا الملف من جديد "
        "وتثبّتت الحين في جوالك. ما يحتاج تسوي أي شي.",
    ),
    ("esim", "fixing"): (
        "We found a problem activating the eSIM for the line ending {line} and we're fixing it. "
        "We expect it to be sorted by {eta}, and we'll message you as soon as it's done.",
        "لقينا مشكلة في تفعيل الشريحة الإلكترونية للرقم المنتهي بـ {line} ونشتغل على حلها. "
        "نتوقع تنحل قبل {eta}، وبنرسل لك أول ما تخلص.",
    ),
    ("data_credit", "fixed"): (
        "Your mobile data on the line ending {line} wasn't connecting, even though your bundle "
        "was active. We've updated your network settings and it's working now. We've also added "
        "SAR {credit} to your balance for the days you couldn't use it.",
        "الإنترنت على الرقم المنتهي بـ {line} ما كان يشتغل مع إن باقتك فعّالة. حدّثنا إعدادات "
        "الشبكة والحين يشتغل. وأضفنا لك {credit} ريال في رصيدك عن الأيام اللي ما قدرت تستخدمه "
        "فيها.",
    ),
    ("data_credit", "fixing"): (
        "Your mobile data on the line ending {line} isn't connecting, even though your bundle is "
        "active. We're fixing it and expect it to work by {eta}. We've already added SAR "
        "{credit} to your balance for the days you couldn't use it.",
        "الإنترنت على الرقم المنتهي بـ {line} ما يشتغل مع إن باقتك فعّالة. نشتغل على حلها "
        "ونتوقع يرجع قبل {eta}. وأضفنا لك {credit} ريال في رصيدك عن الأيام اللي ما قدرت "
        "تستخدمه فيها.",
    ),
    ("service", "fixed"): (
        "We found a problem setting up the line ending {line} and fixed it. Everything is "
        "working now. There's nothing you need to do.",
        "لقينا مشكلة في تجهيز الرقم المنتهي بـ {line} وصلّحناها. كل شي يشتغل الحين. ما يحتاج "
        "تسوي أي شي.",
    ),
    ("service", "fixing"): (
        "We found a problem setting up the line ending {line} and we're fixing it. We expect it "
        "to be sorted by {eta}, and we'll message you as soon as it's done.",
        "لقينا مشكلة في تجهيز الرقم المنتهي بـ {line} ونشتغل على حلها. نتوقع تنحل قبل {eta}، "
        "وبنرسل لك أول ما تخلص.",
    ),
}


def template_for(rule_id: RuleId, playbook_ids: tuple[str, ...]) -> Template:
    if rule_id == "INV-01":
        return "order"
    if rule_id in ("INV-04", "COH-01", "INV-05"):
        return "esim"
    if rule_id == "SIL-01" and "PB-08" in playbook_ids:
        return "data_credit"
    return "service"


def line_suffix(msisdn_masked: str) -> str:
    """ "+966 5• ••• ••31" -> "••31": the last two digits, nothing more."""
    digits = [c for c in msisdn_masked if c.isascii() and c.isdigit()]
    return "••" + "".join(digits[-2:])


def response_hours(owner: str, owner_aggregator_id: str | None) -> int:
    key = owner_aggregator_id if owner == "aggregator" and owner_aggregator_id else owner
    return RESPONSE_HOURS.get(key, DEFAULT_RESPONSE_HOURS)


def riyadh(ms: int) -> datetime:
    return datetime.fromtimestamp(ms / 1000, tz=UTC).astimezone(RIYADH)


def eta(from_ms: int, hours: int) -> Localized:
    """ "5:00 PM today" / "الساعة 5:00 م اليوم", in Saudi time, against `from_ms`'s date."""
    start, at = riyadh(from_ms), riyadh(from_ms + hours * HOUR_MS)
    hour12 = at.hour % 12 or 12
    clock = f"{hour12}:{at.minute:02d}"
    days = (at.date() - start.date()).days
    if days <= 0:
        day_en, day_ar = "today", "اليوم"
    elif days == 1:
        day_en, day_ar = "tomorrow", "بكرة"
    else:
        day_en, day_ar = f"on {at:%d %b}", f"يوم {at.day}/{at.month}"
    am = at.hour < 12
    return Localized(
        en=f"{clock} {'AM' if am else 'PM'} {day_en}",
        ar=f"الساعة {clock} {'ص' if am else 'م'} {day_ar}",
    )


def render(
    template: Template,
    kind: Kind,
    msisdn_masked: str,
    when: Localized,
    credit_sar: int = 20,
) -> Localized:
    en, ar = TEMPLATES[(template, kind)]
    line = line_suffix(msisdn_masked)
    return Localized(
        en=en.format(line=line, eta=when.en, credit=credit_sar),
        ar=ar.format(line=f"{LRI}{line}{PDI}", eta=when.ar, credit=credit_sar),
    )


def message(
    pc: PreCase,
    kind: Kind,
    playbook_ids: tuple[str, ...],
    at: int,
    owner: str,
    owner_aggregator_id: str | None,
) -> Localized:
    """Both languages of one pre-case's message; the customer gets `pc.language`'s."""
    when = eta(at, response_hours(owner, owner_aggregator_id))
    return render(template_for(pc.rule_id, playbook_ids), kind, pc.msisdn_masked, when)


def preview(
    precases: list[PreCase],
    playbook_ids: tuple[str, ...],
    owner: str,
    owner_aggregator_id: str | None,
    now: int,
    last_sent_at: int | None,
    fixing_at: int | None = None,
) -> NotificationPreview:
    """The incident's preview, rendered for its first pre-case, plus what was sent.

    Once a "fixing" message has gone out, its ETA is the one the customer read (from `fixing_at`),
    so the preview doesn't drift forward with the clock.
    """
    by_language: Counter[Locale] = Counter(pc.language for pc in precases)
    sent = Counter(pc.notified for pc in precases if pc.notified is not None)
    first = precases[0]
    return NotificationPreview(
        fixed=message(first, "fixed", playbook_ids, now, owner, owner_aggregator_id),
        fixing=message(first, "fixing", playbook_ids, fixing_at or now, owner, owner_aggregator_id),
        sent=SentCounts(fixed=sent["fixed"], fixing=sent["fixing"]),
        by_language=dict(by_language),
        last_sent_at=last_sent_at,
    )
