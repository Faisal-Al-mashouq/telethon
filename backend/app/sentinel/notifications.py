"""Customer messages (docs/sentinel/DESIGN.md §8).

One message per pre-case when it closes: `fixed` after a passed verify, `fixing` with an honest ETA
when it escalates. The customer's stored language; both languages for the preview. The line is
"the line ending ••31" (the last two digits of the masked MSISDN). No order id, pre-case,
incident or playbook id, hash, vendor or cohort ever reaches a customer, and the fault's owner is
never named: the message is signed by the brand on the customer's own line.

Saudi time without a tz database: Windows has none and `tzdata` is not a dependency, so
`zoneinfo` would raise on the demo laptop. Saudi Arabia has no DST, so a fixed +03:00 is exact.
"""

from collections import Counter
from datetime import UTC, datetime, timedelta, timezone
from typing import Literal

from app.domain.types import Locale, Localized
from app.sentinel.models import NotificationPreview, PreCase, RuleId, SentByLanguage, SentCounts

RIYADH = timezone(timedelta(hours=3), "AST")
EN_DASH = "–"  # noqa: RUF001 (a sign-off dash, not a hyphen)
LRI, PDI = "⁦", "⁩"  # left-to-right isolate, pop directional isolate
HOUR_MS = 3_600_000
# How long each owner takes to fix what Sentinel hands them (the honest ETA).
RESPONSE_HOURS: dict[str, int] = {"nova": 4, "rawabi": 6, "sahab": 8, "soob": 4}
DEFAULT_RESPONSE_HOURS = 8

Kind = Literal["fixed", "fixing"]
Template = Literal["order", "esim", "data", "data_credit", "service"]

# The line's own brand signs each message (`{brand}`); the fault's owner, cohort or vendor never
# appears. Arabic is formal MSA, as an operator's SMS is.
TEMPLATES: dict[tuple[Template, Kind], tuple[str, str]] = {
    ("order", "fixed"): (
        "Your payment for the line ending {line} went through, but your order didn't open. "
        "We spotted it and fixed it, and your order is now active. There's nothing you need to "
        "do. {brand}",
        "عميلنا العزيز، وصلت دفعتك للرقم المنتهي بـ {line} لكن طلبك لم يُنشأ، وقد عالجنا "
        "المشكلة وأصبح طلبك مفعّلًا. لا يلزمك أي إجراء. {brand}",
    ),
    ("order", "fixing"): (
        "Your payment for the line ending {line} went through, but your order hasn't opened yet. "
        "We're fixing it and expect it to be ready by {eta}. You won't be charged twice. {brand}",
        "عميلنا العزيز، وصلت دفعتك للرقم المنتهي بـ {line} لكن طلبك لم يُنشأ بعد. نعمل على "
        "معالجة ذلك ونتوقع جاهزيته قبل {eta}، ولن يُخصم المبلغ مرة أخرى. {brand}",
    ),
    ("esim", "fixed"): (
        "Your eSIM for the line ending {line} couldn't download. We've sent the profile again "
        "and it's now installed on your phone. There's nothing you need to do. {brand}",
        "عميلنا العزيز، تعذّر تنزيل الشريحة الإلكترونية للرقم المنتهي بـ {line}، وقد أعدنا "
        "إرسالها وتم تثبيتها. لا يلزمك أي إجراء. {brand}",
    ),
    ("esim", "fixing"): (
        "We found a problem activating the eSIM for the line ending {line} and we're fixing it. "
        "We expect it to be sorted by {eta}, and we'll message you as soon as it's done. {brand}",
        "عميلنا العزيز، رصدنا مشكلة في تفعيل الشريحة الإلكترونية للرقم المنتهي بـ {line} "
        "ونعمل على حلها، ونتوقع حلها قبل {eta}. سنراسلك فور الانتهاء. {brand}",
    ),
    ("data", "fixed"): (
        "Your mobile data on the line ending {line} wasn't connecting, even though your bundle "
        "was active. We've updated your network settings and it's working now. There's nothing "
        "you need to do. {brand}",
        "عميلنا العزيز، لم تكن خدمة البيانات تعمل على الرقم المنتهي بـ {line} رغم أن باقتك "
        "فعّالة، وقد حدّثنا إعدادات الشبكة وأصبحت تعمل الآن. لا يلزمك أي إجراء. {brand}",
    ),
    ("data", "fixing"): (
        "Your mobile data on the line ending {line} isn't connecting, even though your bundle is "
        "active. We're fixing it and expect it to work by {eta}, and we'll message you as soon "
        "as it's done. {brand}",
        "عميلنا العزيز، خدمة البيانات لا تعمل على الرقم المنتهي بـ {line} رغم أن باقتك "
        "فعّالة. نعمل على حلها ونتوقع عودتها قبل {eta}، وسنراسلك فور الانتهاء. {brand}",
    ),
    ("data_credit", "fixed"): (
        "Your mobile data on the line ending {line} wasn't connecting, even though your bundle "
        "was active. We've updated your network settings and it's working now. We've also added "
        "SAR {credit} to your balance for the days you couldn't use it. {brand}",
        "عميلنا العزيز، لم تكن خدمة البيانات تعمل على الرقم المنتهي بـ {line} رغم أن باقتك "
        "فعّالة، وقد حدّثنا إعدادات الشبكة وأصبحت تعمل الآن. كما أضفنا {credit} ر.س إلى رصيدك "
        "عن الأيام التي لم تتمكن فيها من استخدامها. {brand}",
    ),
    ("data_credit", "fixing"): (
        "Your mobile data on the line ending {line} isn't connecting, even though your bundle is "
        "active. We're fixing it and expect it to work by {eta}. We've already added SAR "
        "{credit} to your balance for the days you couldn't use it. {brand}",
        "عميلنا العزيز، خدمة البيانات لا تعمل على الرقم المنتهي بـ {line} رغم أن باقتك "
        "فعّالة. نعمل على حلها ونتوقع عودتها قبل {eta}، وقد أضفنا {credit} ر.س إلى رصيدك عن "
        "الأيام التي لم تتمكن فيها من استخدامها. {brand}",
    ),
    ("service", "fixed"): (
        "We found a problem setting up the line ending {line} and fixed it. Everything is "
        "working now. There's nothing you need to do. {brand}",
        "عميلنا العزيز، رصدنا مشكلة في تجهيز الرقم المنتهي بـ {line} وقد عالجناها، وكل شيء "
        "يعمل الآن. لا يلزمك أي إجراء. {brand}",
    ),
    ("service", "fixing"): (
        "We found a problem setting up the line ending {line} and we're fixing it. We expect it "
        "to be sorted by {eta}, and we'll message you as soon as it's done. {brand}",
        "عميلنا العزيز، رصدنا مشكلة في تجهيز الرقم المنتهي بـ {line} ونعمل على حلها، ونتوقع "
        "حلها قبل {eta}. سنراسلك فور الانتهاء. {brand}",
    ),
}

# The brand on the customer's line: it signs the message and is the SMS sender ID.
BRANDS: dict[str, tuple[str, str, str]] = {
    "nova": ("NovaMobile", "Nova Mobile", "نوفا موبايل"),
    "rawabi": ("RawabiConnect", "Rawabi Connect", "روابي كونكت"),
    "sahab": ("SahabTelecom", "Sahab Telecom", "سحاب للاتصالات"),
}
DEFAULT_BRAND = ("Soob", "Soob", "صوب")


def brand(aggregator_id: str | None) -> tuple[str, str, str]:
    """(sender ID, English sign-off, Arabic sign-off) for the line's aggregator."""
    return BRANDS.get(aggregator_id or "", DEFAULT_BRAND)


def credited(pc: PreCase, kind: Kind) -> bool:
    """The credit sentence is true for this pre-case: its PB-08 credit ran (and, for a `fixed`
    message, the ledger confirmed it). Never from the plan: a kill switch can stop the credit."""
    return any(
        a.playbook_id == "PB-08"
        and a.result == "ok"
        and (kind == "fixing" or a.verified_at is not None)
        for a in pc.actions
    )


def template_for(rule_id: RuleId, *, credited: bool) -> Template:
    if rule_id == "INV-01":
        return "order"
    if rule_id in ("INV-04", "COH-01", "INV-05"):
        return "esim"
    if rule_id == "SIL-01":
        return "data_credit" if credited else "data"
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


HALF_HOUR_MS = HOUR_MS // 2


def round_up_half_hour(ms: int) -> int:
    """Up to the next :00 or :30, so a promise reads like one a person would make."""
    return -(-ms // HALF_HOUR_MS) * HALF_HOUR_MS


def eta(from_ms: int, hours: int) -> Localized:
    """ "5:00 PM today" / "الساعة 5:00 م اليوم", in Saudi time, against `from_ms`'s date, rounded
    up to the next half hour (Riyadh is a whole number of hours from UTC)."""
    start, at = riyadh(from_ms), riyadh(round_up_half_hour(from_ms + hours * HOUR_MS))
    hour12 = at.hour % 12 or 12
    clock = f"{hour12}:{at.minute:02d}"
    days = (at.date() - start.date()).days
    if days <= 0:
        day_en, day_ar = "today", "اليوم"
    elif days == 1:
        day_en, day_ar = "tomorrow", "غدًا"
    else:
        day_en, day_ar = f"on {at:%d %b}", f"في {at.day}/{at.month}"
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
    aggregator_id: str | None = None,
) -> Localized:
    en, ar = TEMPLATES[(template, kind)]
    line = line_suffix(msisdn_masked)
    _, brand_en, brand_ar = brand(aggregator_id)
    return Localized(
        en=en.format(line=line, eta=when.en, credit=credit_sar, brand=f"{EN_DASH} {brand_en}"),
        ar=ar.format(line=f"{LRI}{line}{PDI}", eta=when.ar, credit=credit_sar, brand=brand_ar),
    )


def message(
    pc: PreCase,
    kind: Kind,
    at: int,
    owner: str,
    owner_aggregator_id: str | None,
    *,
    credit: bool | None = None,
) -> Localized:
    """Both languages of one pre-case's message; the customer gets `pc.language`'s.

    The credit sentence follows what ran for this pre-case (`credited`) unless `credit` says
    otherwise (the preview, before anything has been sent).
    """
    when = eta(at, response_hours(owner, owner_aggregator_id))
    has_credit = credited(pc, kind) if credit is None else credit
    template = template_for(pc.rule_id, credited=has_credit)
    return render(template, kind, pc.msisdn_masked, when, aggregator_id=pc.aggregator_id)


def _shown(
    precases: list[PreCase],
    kind: Kind,
    credit_planned: bool,
    at: int,
    owner: str,
    owner_aggregator_id: str | None,
) -> Localized:
    """What customers read for `kind`: the most common message actually sent (ties go to the one
    without a credit); before any was sent, what the plan will send."""
    # Never show a line that reads like one handed to a person: on the stage the same screen lists
    # the escalated lines, and a "fixed" SMS to "••35" beside an unfixed "••35" reads as a lie.
    escalated = {line_suffix(pc.msisdn_masked) for pc in precases if pc.status == "escalated"}
    clear = [pc for pc in precases if line_suffix(pc.msisdn_masked) not in escalated]
    sent = [pc for pc in clear or precases if pc.notified == kind]
    if not sent:
        first = (clear or precases)[0]
        return message(first, kind, at, owner, owner_aggregator_id, credit=credit_planned)
    with_credit = [pc for pc in sent if credited(pc, kind)]
    without = [pc for pc in sent if not credited(pc, kind)]
    pick = with_credit[0] if len(with_credit) > len(without) else without[0]
    return message(pick, kind, at, owner, owner_aggregator_id)


def preview(
    precases: list[PreCase],
    credit_planned: bool,
    owner: str,
    owner_aggregator_id: str | None,
    now: int,
    last_sent_at: int | None,
    fixing_at: int | None = None,
) -> NotificationPreview:
    """The incident's preview plus what was sent.

    Each message is rendered from what was sent (`_shown`), so a credit the kill switch stopped is
    never promised. Once a "fixing" message has gone out, its ETA is the one the customer read
    (from `fixing_at`), so the preview doesn't drift forward with the clock.
    """
    by_language: Counter[Locale] = Counter(pc.language for pc in precases)
    sent = Counter(pc.notified for pc in precases if pc.notified is not None)
    sent_fixed: Counter[Locale] = Counter(pc.language for pc in precases if pc.notified == "fixed")
    sent_fixing: Counter[Locale] = Counter(
        pc.language for pc in precases if pc.notified == "fixing"
    )
    return NotificationPreview(
        fixed=_shown(precases, "fixed", credit_planned, now, owner, owner_aggregator_id),
        fixing=_shown(
            precases, "fixing", credit_planned, fixing_at or now, owner, owner_aggregator_id
        ),
        sent=SentCounts(fixed=sent["fixed"], fixing=sent["fixing"]),
        sent_by_language=SentByLanguage(fixed=dict(sent_fixed), fixing=dict(sent_fixing)),
        by_language=dict(by_language),
        last_sent_at=last_sent_at,
        sender=brand(Counter(pc.aggregator_id for pc in precases).most_common(1)[0][0])[0]
        if precases
        else None,
    )
