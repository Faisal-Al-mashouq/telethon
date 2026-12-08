"""Grouping pre-cases into incidents (docs/sentinel/DESIGN.md §2.4, §4.2, §5.3, §6.1).

Every pre-case joins the incident with its signature `rule|cohortKey|ownerToken`. The incident
exists internally from its first pre-case and is published (id, `openedAt`, frozen facts) once it
has 5. Its facts (title, summary, triangulation, cohort comparison, evidence, linked change,
confidence, detection latency) are computed at publish and again only when its count changes.
`remediation` and `notifications` are owned by the playbook and notification steps.
"""

from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field
from statistics import median

from app.domain.types import Localized
from app.sentinel.attribution import Signals, confidence
from app.sentinel.cohorts import (
    CELL_RATIO_THRESHOLD,
    ChangeRecord,
    CohortStat,
    iso,
    pool_label,
)
from app.sentinel.invariants import RULES, Rule
from app.sentinel.models import (
    DIM_APN_PROFILE,
    DIM_DEVICE_MODEL,
    DIM_ESIM_VENDOR,
    DIM_FIRMWARE,
    DIM_PAYMENT_ROUTE,
    DIM_PLAN_FAMILY,
    AttributionBasis,
    CohortRow,
    EvidenceItem,
    Incident,
    IncidentDetail,
    IncidentStatus,
    LinkedChange,
    NotificationPreview,
    PreCase,
    PreCaseStatus,
    Remediation,
    RuleId,
    SentinelOwner,
    Signal,
    Triangulation,
)

PUBLISH_AT = 5
TIMES = chr(0xD7)  # the multiplication sign, as in "1.3 times its neighbours"
MAX_INCIDENT_EVIDENCE = 8
MAX_PRECASE_EVIDENCE = 6
BASIS_BY_ROW: dict[int, AttributionBasis] = {
    1: "cell",
    2: "cohort",
    3: "line",
    4: "config",
    5: "none",
    6: "none",
}


def signature(rule_id: RuleId, cohort_key: str, token: str) -> str:
    return f"{rule_id}|{cohort_key}|{token}"


@dataclass(frozen=True, slots=True)
class PrecaseSignals:
    """What attribution saw when the pre-case opened (kept beside it, never on the wire)."""

    signals: Signals
    row: int
    cell_ratio: float


@dataclass(frozen=True, slots=True)
class IncidentFacts:
    """Frozen at publish; recomputed only when the incident's count changes (§4.2)."""

    count: int
    title: Localized
    summary: Localized
    basis: AttributionBasis
    confidence: float
    first_seen: int
    detection_latency_ms: int
    triangulation: Triangulation
    cohort_comparison: list[CohortRow]
    evidence: list[EvidenceItem]
    linked_change: LinkedChange | None


@dataclass(slots=True)
class IncidentRecord:
    signature: str
    rule_id: RuleId
    cohort_key: str
    cohort: dict[str, str]
    owner: SentinelOwner
    owner_aggregator_id: str | None
    precase_ids: list[str] = field(default_factory=list)
    id: str | None = None  # "inc_001", assigned at publish
    opened_at: int | None = None
    facts: IncidentFacts | None = None
    status: IncidentStatus = "open"
    remediation: Remediation | None = None
    notifications: NotificationPreview | None = None

    @property
    def published(self) -> bool:
        return self.id is not None

    @property
    def count(self) -> int:
        return len(self.precase_ids)

    def to_model(self, precases: dict[str, PreCase]) -> Incident:
        assert self.id is not None and self.facts is not None and self.opened_at is not None
        facts = self.facts
        mine = [precases[p] for p in self.precase_ids]
        return Incident(
            id=self.id,
            signature=self.signature,
            rule_id=self.rule_id,
            title=facts.title,
            summary=facts.summary,
            cohort_key=self.cohort_key,
            cohort=self.cohort,
            status=self.status,
            owner=self.owner,
            owner_aggregator_id=self.owner_aggregator_id,
            basis=facts.basis,
            confidence=facts.confidence,
            first_seen=facts.first_seen,
            opened_at=self.opened_at,
            detection_latency_ms=facts.detection_latency_ms,
            count=self.count,
            blast_radius=len({pc.subscriber_id for pc in mine}),
            triangulation=facts.triangulation,
            cohort_comparison=facts.cohort_comparison,
            linked_change=facts.linked_change,
            evidence=facts.evidence,
            remediation=self.remediation or initial_remediation(RULES[self.rule_id], mine),
            notifications=self.notifications or placeholder_notifications(mine),
        )

    def to_detail(self, precases: dict[str, PreCase]) -> IncidentDetail:
        model = self.to_model(precases)
        return IncidentDetail(**dict(model), precase_ids=list(self.precase_ids))


def initial_remediation(rule: Rule, precases: list[PreCase]) -> Remediation:
    """Before the playbook step decides the plan: idle, everyone pending."""
    return Remediation(
        playbook_ids=list(rule.playbooks),
        state="idle",
        total=len(precases),
        pending=len(precases),
    )


def placeholder_notifications(precases: list[PreCase]) -> NotificationPreview:
    """Per-language counts only; the notification step renders the real preview."""
    by_language = Counter(pc.language for pc in precases)
    return NotificationPreview(
        fixed=Localized(en="", ar=""),
        fixing=Localized(en="", ar=""),
        by_language=dict(by_language),
    )


def derive_status(statuses: Iterable[PreCaseStatus], executed: bool) -> IncidentStatus:
    """§6.1: resolved when every pre-case is verified or rejected; open until an action ran."""
    items = list(statuses)
    if items and all(s in ("resolved", "false_positive") for s in items):
        return "resolved"
    return "mitigating" if executed else "open"


# Text -----------------------------------------------------------------------------------------


def minutes_en(ms: int) -> str:
    n = max(1, round(ms / 60_000))
    return "1 minute" if n == 1 else f"{n} minutes"


def minutes_ar(ms: int) -> str:
    n = max(1, round(ms / 60_000))
    if n == 1:
        return "دقيقة"
    if n == 2:
        return "دقيقتين"
    return f"{n} دقائق" if n <= 10 else f"{n} دقيقة"


def by_minutes_ar(ms: int) -> str:
    """ "بـ" + minutes: joined to a word (بدقيقتين), spaced with a tatweel before a numeral."""
    phrase = minutes_ar(ms)
    return f"بـ {phrase}" if phrase[0].isdigit() else f"ب{phrase}"


def cases_ar(n: int) -> str:
    """The counted noun for "case": plural only from 3 to 10, singular otherwise (37 حالة)."""
    return "حالات" if 3 <= n <= 10 else "حالة"


def customers_ar(n: int) -> str:
    """ "312 عميلًا": the counted noun agrees with the number (by its last two digits)."""
    tail = n % 100
    if n == 1:
        return "عميل واحد"
    if n == 2:
        return "عميلان"
    if 3 <= tail <= 10:
        return f"{n} عملاء"
    if 11 <= tail <= 99:
        return f"{n} عميلًا"
    return f"{n} عميل"


def days_ar(n: int) -> str:
    """1 «يوم واحد», 2 «يومين», 3-10 «أيام», 11 and up «يومًا»."""
    if n == 1:
        return "يوم واحد"
    if n == 2:
        return "يومين"
    return f"{n} أيام" if 3 <= n <= 10 else f"{n} يومًا"


def pct(rate: float) -> str:
    return f"{rate * 100:.1f}%"


# How a title names a payment route. The planted route reads as its card scheme; any other
# route is named as it is (a dimension, never the cause).
_ROUTE_SUBJECT: dict[str, tuple[str, str]] = {
    "Card · PSP-2": ("Card payments via PSP-2", f"مدفوعات البطاقات عبر {iso('PSP-2')}"),
}


def route_subject(route: str) -> tuple[str, str]:
    return _ROUTE_SUBJECT.get(route, (f"Payments via {route}", f"مدفوعات عبر {iso(route)}"))


def title_for(rule_id: RuleId, cohort: dict[str, str]) -> Localized:
    match rule_id:
        case "INV-01":
            en, ar = route_subject(cohort[DIM_PAYMENT_ROUTE])
            return Localized(
                en=f"{en} captured, no order created",
                ar=f"{ar} انخصمت بدون ما ينشأ الطلب",
            )
        case "INV-04" | "INV-05" | "COH-01":
            device = f"{cohort[DIM_DEVICE_MODEL]} ({cohort[DIM_FIRMWARE]})"
            pool = pool_label(cohort[DIM_ESIM_VENDOR])
            if rule_id == "INV-05":
                return Localized(
                    en=f"eSIMs installed on {device} with {pool} profiles, but lines not enabled",
                    ar=f"الشريحة الإلكترونية انثبتت على {iso(device)} مع ملفات {iso(pool)} "
                    "بس الخط ما تفعّل",
                )
            return Localized(
                en=f"eSIM downloads failing on {device} with {pool} profiles",
                ar=f"فشل تنزيل الشريحة الإلكترونية على {iso(device)} مع ملفات {iso(pool)}",
            )
        case "SIL-01":
            plan, apn = cohort[DIM_PLAN_FAMILY], cohort[DIM_APN_PROFILE]
            return Localized(
                en=f"Paying for data but no data sessions on {plan} lines with {apn}",
                ar=f"يدفعون مقابل البيانات ولا توجد أي جلسة بيانات على خطوط {iso(plan)} "
                f"بإعدادات {iso(apn)}",
            )
        case "INV-02":
            plan = cohort[DIM_PLAN_FAMILY]
            return Localized(
                en=f"Orders completed on {plan}, but lines not provisioned",
                ar=f"طلبات مكتملة على {iso(plan)} بس الخطوط ما تجهّزت",
            )


def _symptom(rule_id: RuleId, n: int, cohort: dict[str, str]) -> tuple[str, str]:
    match rule_id:
        case "INV-01":
            route = cohort[DIM_PAYMENT_ROUTE]
            return (
                f"{n} customers were charged via {route} but no order was created.",
                f"{customers_ar(n)} انخصم منهم المبلغ عبر {iso(route)} بدون ما ينشأ طلبهم.",
            )
        case "INV-04" | "COH-01":
            return (
                f"{n} customers got an activation code but their eSIM never downloaded.",
                f"{customers_ar(n)} استلموا رمز التفعيل لكن شريحتهم الإلكترونية ما نزلت.",
            )
        case "INV-05":
            return (
                f"{n} customers installed their eSIM but their line was never enabled.",
                f"{customers_ar(n)} ثبّتوا شريحتهم الإلكترونية لكن خطهم ما تفعّل.",
            )
        case "SIL-01":
            return (
                f"{n} customers are paying for an active data bundle and their line attaches, "
                "but they had no data session in 7 days.",
                f"{customers_ar(n)} يدفعون باقة بيانات فعّالة وخطهم متصل، "
                "لكن لا توجد أي جلسة بيانات خلال 7 أيام.",
            )
        case "INV-02":
            return (
                f"{n} customers completed an order but their line was never provisioned.",
                f"{customers_ar(n)} أكملوا طلبهم لكن خطهم ما تجهّز.",
            )


def _scope(rule_id: RuleId, cohort: dict[str, str]) -> tuple[str, str]:
    match rule_id:
        case "INV-01":
            return (
                "Only this payment route is affected; the other routes look normal.",
                "المشكلة محصورة في هذا المسار، والمسارات الثانية سليمة.",
            )
        case "SIL-01":
            plan, apn = cohort[DIM_PLAN_FAMILY], cohort[DIM_APN_PROFILE]
            return (
                f"Only {plan} lines on {apn} are affected.",
                f"المشكلة محصورة في خطوط {iso(plan)} على {iso(apn)}.",
            )
    return (
        "Only this phone, firmware and SM-DP+ pool are affected.",
        f"المشكلة محصورة في هذا الجوال وإصدار النظام ومجموعة {iso('SM-DP+')}.",
    )


_ROW_SENTENCES: dict[int, tuple[str, str]] = {
    1: (
        "Their cells show high session failures, so the operator network is the likely cause.",
        "الأبراج اللي يستخدمونها فيها فشل جلسات عالي، والسبب غالبًا شبكة المشغّل.",
    ),
    3: ("The failures are isolated to individual lines.", "الفشل محصور في خطوط فردية."),
    4: (
        "Their lines were rejected for APN settings.",
        f"خطوطهم انرفضت بسبب إعدادات {iso('APN')}.",
    ),
    5: (
        "The cell and cohort signals conflict, so a person should look.",
        "إشارات الأبراج والفئة متعارضة، فيحتاج شخص يراجعها.",
    ),
    6: (
        "No cell, cohort or line signal explains it, so a person should look.",
        "ما فيه إشارة من الأبراج أو الفئة أو الخط تفسّرها، فيحتاج شخص يراجعها.",
    ),
}


def summary_for(
    rule_id: RuleId,
    n: int,
    cohort: dict[str, str],
    tri: Triangulation,
    change: LinkedChange | None,
) -> Localized:
    en, ar = _symptom(rule_id, n, cohort)
    parts_en, parts_ar = [en], [ar]
    if tri.row == 2:
        scope_en, scope_ar = _scope(rule_id, cohort)
        parts_en.append(scope_en)
        parts_ar.append(scope_ar)
    elif tri.row in _ROW_SENTENCES:
        row_en, row_ar = _ROW_SENTENCES[tri.row]
        parts_en.append(row_en)
        parts_ar.append(row_ar)
    if change is not None:
        parts_en.append(
            f"It started {minutes_en(change.lead_ms)} after a linked change: {change.summary.en}."
        )
        parts_ar.append(
            f"بدأت بعد {minutes_ar(change.lead_ms)} من تغيير مرتبط: {change.summary.ar}."
        )
    else:
        parts_en.append("No deploy or config change in the 4 hours before.")
        parts_ar.append("ما فيه نشر أو تغيير إعدادات خلال الـ 4 ساعات اللي قبلها.")
    lines_normal = tri.line.state == "normal"
    if tri.cell.state == "normal" and lines_normal:
        parts_en.append("Cells and individual lines look normal.")
        parts_ar.append("الأبراج والخطوط الفردية سليمة.")
    elif tri.cell.state == "na" and lines_normal:
        parts_en.append("Individual lines look normal.")
        parts_ar.append("الخطوط الفردية سليمة.")
    return Localized(en=" ".join(parts_en), ar=" ".join(parts_ar))


def _cohort_claim(rule_id: RuleId, stat: CohortStat, cohort: dict[str, str]) -> Localized:
    rate, base, n = pct(stat.rate), pct(stat.baseline), f"{stat.n:,}"
    z = f"z = {stat.z:.1f}"
    match rule_id:
        case "INV-01":
            return Localized(
                en=f"{rate} of {n} captures on this route in the last 15 minutes have no order; "
                f"baseline {base} ({z})",
                ar=f"{rate} من {n} عملية دفع على هذا المسار خلال آخر 15 دقيقة ما لها طلب، "
                f"والمعدل المعتاد {base} ({iso(z)})",
            )
        case "SIL-01":
            plan, apn = cohort[DIM_PLAN_FAMILY], cohort[DIM_APN_PROFILE]
            return Localized(
                en=f"{rate} of {n} {plan} lines on {apn} had no data session in 7 days; "
                f"baseline {base} ({z})",
                ar=f"{rate} من {n} خط {iso(plan)} على {iso(apn)} ما كان لها ولا جلسة بيانات "
                f"خلال 7 أيام، والمعدل المعتاد {base} ({iso(z)})",
            )
    return Localized(
        en=f"{rate} of {n} activations in this cohort failed their first download; "
        f"baseline {base} ({z})",
        ar=f"فشل التنزيل الأول في {rate} من {n} تفعيل في هذه الفئة، "
        f"والمعدل المعتاد {base} ({iso(z)})",
    )


def incident_evidence(
    rule_id: RuleId,
    cohort: dict[str, str],
    tri: Triangulation,
    stat: CohortStat | None,
    comparison: list[CohortRow],
    change: LinkedChange | None,
    change_event_id: str | None,
    now: int,
) -> list[EvidenceItem]:
    items: list[EvidenceItem] = []
    if change is not None:
        items.append(
            EvidenceItem(
                ts=change.at,
                event_id=change_event_id,
                claim=Localized(
                    en=f"{change.summary.en}, {minutes_en(change.lead_ms)} "
                    "before the first affected customer",
                    ar=f"{change.summary.ar}، قبل أول عميل متأثر {by_minutes_ar(change.lead_ms)}",
                ),
            )
        )
    if stat is not None:
        items.append(EvidenceItem(ts=now, claim=_cohort_claim(rule_id, stat, cohort)))
    others = [r for r in comparison if not r.is_incident_cohort and r.n > 0]
    if others and tri.cohort.state == "high":
        top = pct(max(r.rate for r in others))
        items.append(
            EvidenceItem(
                ts=now,
                claim=Localized(
                    en=f"Every comparison cohort stays near its baseline (highest {top})",
                    ar=f"كل الفئات المقارنة قريبة من معدلها المعتاد (أعلاها {top})",
                ),
            )
        )
    if tri.cell.state != "na" and tri.cell.value is not None:
        ratio = f"{tri.cell.value:.1f}{TIMES}"
        limit = f"{CELL_RATIO_THRESHOLD:.0f}{TIMES}"
        if tri.cell.state == "normal":
            claim = Localized(
                en=f"Cells look normal: the worst is {ratio} its neighbours (threshold {limit})",
                ar=f"الأبراج سليمة: أسوأ برج {iso(ratio)} من جيرانه (الحد {iso(limit)})",
            )
        else:
            claim = Localized(
                en=f"Cells are degraded: the worst is {ratio} its neighbours (threshold {limit})",
                ar=f"الأبراج فيها مشكلة: أسوأ برج {iso(ratio)} من جيرانه (الحد {iso(limit)})",
            )
        items.append(EvidenceItem(ts=now, claim=claim))
    isolated, n = tri.line.isolated or 0, tri.line.n or 0
    items.append(
        EvidenceItem(
            ts=now,
            claim=Localized(
                en=f"{isolated} of {n} failures are isolated to a single line",
                ar=f"{isolated} من {n} {cases_ar(n)} فشل محصورة في خط واحد",
            ),
        )
    )
    return items[:MAX_INCIDENT_EVIDENCE]


# Facts ----------------------------------------------------------------------------------------


def _mode_row(rows: Iterable[int]) -> int:
    counts = Counter(rows)
    best = max(counts.values())
    return min(r for r, c in counts.items() if c == best)


def triangulate(
    rule: Rule, signals: list[PrecaseSignals], stat: CohortStat | None
) -> Triangulation:
    n = len(signals)
    if not rule.radio:
        cell = Signal(state="na")
    else:
        high = sum(s.signals.cell == "high" for s in signals)
        worst = max((s.cell_ratio for s in signals), default=0.0)
        cell = Signal(
            state="high" if high * 2 > n else "normal",
            value=round(worst, 1),  # the precision the evidence and the screen show
            baseline=CELL_RATIO_THRESHOLD,
        )
    if stat is None:
        cohort = Signal(state="na")
    else:
        cohort = Signal(
            state="high" if stat.bad else "normal",
            value=round(stat.rate, 4),
            baseline=stat.baseline,
            n=stat.n,
            z=round(stat.z, 1),
        )
    isolated = sum(s.signals.line_bad for s in signals)
    line = Signal(state="high" if isolated * 2 > n else "normal", isolated=isolated, n=n)
    return Triangulation(
        cell=cell,
        cohort=cohort,
        line=line,
        apn_reject=any(s.signals.apn_reject for s in signals),
        row=_mode_row(s.row for s in signals),  # ty: ignore[invalid-argument-type]
    )


def linked_change(change: ChangeRecord | None, first_seen: int) -> LinkedChange | None:
    if change is None:
        return None
    soob = change.owner == "soob"
    return LinkedChange(
        change_id=change.change_id,
        kind="deploy" if change.kind == "deploy" else "config",
        at=change.at,
        owner="soob" if soob else "aggregator",
        owner_aggregator_id=None if soob else change.owner,
        summary=change.summary,
        lead_ms=first_seen - change.at,
    )


def change_agrees(change: LinkedChange | None, record: IncidentRecord) -> bool:
    return (
        change is not None
        and change.owner == record.owner
        and change.owner_aggregator_id == record.owner_aggregator_id
    )


def build_facts(
    record: IncidentRecord,
    precases: list[PreCase],
    signals: list[PrecaseSignals],
    stat: CohortStat | None,
    comparison: list[CohortRow],
    change: ChangeRecord | None,
    now: int,
) -> IncidentFacts:
    rule = RULES[record.rule_id]
    first_seen = min(pc.first_event_at for pc in precases)
    tri = triangulate(rule, signals, stat)
    link = linked_change(change, first_seen)
    count = len(precases)
    return IncidentFacts(
        count=count,
        title=title_for(record.rule_id, record.cohort),
        summary=summary_for(record.rule_id, count, record.cohort, tri, link),
        basis=BASIS_BY_ROW[tri.row],
        confidence=confidence(tri.row, change_agrees(link, record), count),
        first_seen=first_seen,
        detection_latency_ms=int(median(pc.latency_ms for pc in precases)),
        triangulation=tri,
        cohort_comparison=comparison,
        evidence=incident_evidence(
            record.rule_id,
            record.cohort,
            tri,
            stat,
            comparison,
            link,
            change.event_id if change else None,
            now,
        ),
        linked_change=link,
    )


# Pre-case evidence ----------------------------------------------------------------------------

_TRIGGER_CLAIM: dict[RuleId, Localized] = {
    "INV-01": Localized(en="Payment captured", ar="تم خصم المبلغ"),
    "INV-02": Localized(en="Order completed", ar="اكتمل الطلب"),
    "INV-04": Localized(en="Activation code issued", ar="صدر رمز التفعيل"),
    "INV-05": Localized(en="eSIM downloaded", ar="نزلت الشريحة الإلكترونية"),
}
_OVERDUE_CLAIM: dict[RuleId, Localized] = {
    "INV-01": Localized(en="No order created within 60 seconds", ar="لم يُنشأ طلب خلال 60 ثانية"),
    "INV-02": Localized(en="Line not provisioned within 5 minutes", ar="الخط ما تجهّز خلال 5 دقائق"),
    "INV-04": Localized(
        en="No completed download within 10 minutes", ar="ما اكتمل التنزيل خلال 10 دقائق"
    ),
    "INV-05": Localized(en="Line not enabled within 2 minutes", ar="الخط ما تفعّل خلال دقيقتين"),
}
_FAILURE_CLAIM: dict[str, Localized] = {
    "esim.download": Localized(en="eSIM download failed", ar="فشل تنزيل الشريحة الإلكترونية"),
    "session": Localized(en="Data session failed", ar="فشلت جلسة البيانات"),
    "port": Localized(en="Port request rejected", ar="انرفض طلب نقل الرقم"),
}


def expectation_evidence(
    rule_id: RuleId,
    trigger_event_id: str,
    first_event_at: int,
    overdue_at: int,
    failures: Iterable[tuple[str, str, int]],
) -> list[EvidenceItem]:
    items = [
        EvidenceItem(ts=first_event_at, event_id=trigger_event_id, claim=_TRIGGER_CLAIM[rule_id])
    ]
    for step, event_id, ts in failures:
        if ts >= first_event_at and step in _FAILURE_CLAIM:
            items.append(EvidenceItem(ts=ts, event_id=event_id, claim=_FAILURE_CLAIM[step]))
    items = items[: MAX_PRECASE_EVIDENCE - 1]
    items.append(EvidenceItem(ts=overdue_at, claim=_OVERDUE_CLAIM[rule_id]))
    return items


def silent_evidence(
    charged_at: int | None,
    charge_event_id: str | None,
    rollup_at: int,
    rollup_event_id: str | None,
    attach_days: int,
) -> list[EvidenceItem]:
    items: list[EvidenceItem] = []
    if charged_at is not None:
        items.append(
            EvidenceItem(
                ts=charged_at,
                event_id=charge_event_id,
                claim=Localized(en="Data bundle charged", ar="انخصمت قيمة باقة البيانات"),
            )
        )
    items.append(
        EvidenceItem(
            ts=rollup_at,
            event_id=rollup_event_id,
            claim=Localized(
                en=f"7-day usage: attached on {attach_days} day{'' if attach_days == 1 else 's'}, "
                "0 data sessions",
                ar=f"استخدام 7 أيام: متصل {days_ar(attach_days)}، ولا توجد أي جلسة بيانات",
            ),
        )
    )
    return items
