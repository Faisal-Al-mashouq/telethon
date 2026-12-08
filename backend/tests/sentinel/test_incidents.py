import pytest

from app.domain.types import Localized, dump
from app.sentinel.attribution import Signals
from app.sentinel.cohorts import ChangeRecord, CohortStat, comparison_rows
from app.sentinel.incidents import (
    MAX_PRECASE_EVIDENCE,
    IncidentRecord,
    PrecaseSignals,
    build_facts,
    by_minutes_ar,
    cases_ar,
    change_agrees,
    customers_ar,
    days_ar,
    derive_status,
    expectation_evidence,
    linked_change,
    minutes_ar,
    minutes_en,
    route_subject,
    signature,
    silent_evidence,
    summary_for,
    title_for,
    triangulate,
)
from app.sentinel.invariants import RULES
from app.sentinel.models import PreCase, PreCaseStatus

T = 1_765_274_400_000
ESIM = {"deviceModel": "Galaxy A56 5G", "firmware": "A566BXXS6CZK2", "esimVendor": "B"}
KEY = "Galaxy A56 5G|A566BXXS6CZK2|poolB"
NOVA_CHANGE = ChangeRecord(
    change_id="NM-CHG-0877",
    event_id="chg-nova-77",
    kind="config",
    at=T - 7_200_000,
    owner="nova",
    component="Nova SM-DP+ profile template, pool B",
    scope_dim="esimVendor",
    scope_value="B",
    summary=Localized(en="Nova Mobile changed the template", ar="غيّرت نوفا القالب"),
)


def precase(n: int, latency: int = 500, first: int = T - 6_900_000, lang: str = "ar") -> PreCase:
    return PreCase.model_validate(
        {
            "id": f"pc_{n:05d}",
            "ruleId": "INV-04",
            "subscriberId": f"{n:016x}",
            "msisdnMasked": "+966 5• ••• ••31",
            "language": lang,
            "aggregatorId": "nova",
            "cohortKey": KEY,
            "severity": 3,
            "firstEventAt": first + n,
            "breachAt": T,
            "detectedAt": T + latency,
            "latencyMs": latency,
            "evidence": [],
            "owner": "aggregator",
            "ownerAggregatorId": "nova",
            "basis": "cohort",
            "confidence": 0.6,
            "status": "open",
        }
    )


def sig(
    row: int = 2, cell: str = "normal", ratio: float = 1.2, failures: int = 0
) -> PrecaseSignals:
    return PrecaseSignals(Signals(cell, row == 2, failures, False), row, ratio)  # ty: ignore[invalid-argument-type]


def record() -> IncidentRecord:
    return IncidentRecord(
        signature=signature("INV-04", KEY, "aggregator:nova"),
        rule_id="INV-04",
        cohort_key=KEY,
        cohort=ESIM,
        owner="aggregator",
        owner_aggregator_id="nova",
    )


def test_signature() -> None:
    assert signature("INV-01", "Card · PSP-2", "soob") == "INV-01|Card · PSP-2|soob"


@pytest.mark.parametrize(
    ("statuses", "executed", "status"),
    [
        (["open", "open"], False, "open"),
        (["escalated", "open"], False, "open"),  # blocked by a kill switch before any action
        (["verifying", "resolved"], True, "mitigating"),
        (["resolved", "escalated"], True, "mitigating"),  # people still affected
        (["resolved", "false_positive"], True, "resolved"),
        (["resolved", "resolved"], True, "resolved"),
    ],
)
def test_incident_status_transitions(
    statuses: list[PreCaseStatus], executed: bool, status: str
) -> None:
    assert derive_status(statuses, executed) == status


def test_minutes_in_both_languages() -> None:
    assert minutes_en(60_000) == "1 minute"
    assert minutes_en(300_000) == "5 minutes"
    assert [minutes_ar(m * 60_000) for m in (1, 2, 5, 12)] == [
        "دقيقة",
        "دقيقتين",
        "5 دقائق",
        "12 دقيقة",
    ]


def test_arabic_by_minutes_attaches_the_preposition_to_a_word() -> None:
    assert [by_minutes_ar(m * 60_000) for m in (1, 2, 5, 12)] == [
        "بدقيقة",
        "بدقيقتين",
        "بـ 5 دقائق",
        "بـ 12 دقيقة",
    ]


def test_arabic_case_noun_agrees_with_the_count() -> None:
    assert [cases_ar(n) for n in (1, 2, 3, 10, 11, 37, 312)] == [
        "حالة",
        "حالة",
        "حالات",
        "حالات",
        "حالة",
        "حالة",
        "حالة",
    ]


def test_titles_isolate_latin_runs_in_arabic() -> None:
    title = title_for("INV-04", ESIM)
    assert (
        title.en
        == "eSIM downloads failing on Galaxy A56 5G (A566BXXS6CZK2) with SM-DP+ pool B profiles"
    )
    assert "⁦Galaxy A56 5G (A566BXXS6CZK2)⁩" in title.ar
    assert title_for("INV-01", {"paymentRoute": "Card · PSP-2"}).ar.endswith("بدون ما ينشأ الطلب")
    silent = title_for("SIL-01", {"planFamily": "Data-XL", "apnProfile": "apn-v14"})
    assert "Data-XL" in silent.en and "⁦apn-v14⁩" in silent.ar
    assert title_for("INV-05", ESIM).en.endswith("but lines not enabled")
    assert title_for("INV-02", {"planFamily": "Data-S"}).en.startswith("Orders completed")


def test_triangulation_for_a_cohort_defect() -> None:
    stat = CohortStat(KEY, 1733, 312, 0.02)
    tri = triangulate(RULES["INV-04"], [sig(ratio=1.1), sig(ratio=1.3), sig()], stat)
    assert tri.row == 2
    assert (tri.cell.state, tri.cell.value, tri.cell.baseline) == ("normal", 1.3, 2.0)
    assert (tri.cohort.state, tri.cohort.value, tri.cohort.z) == ("high", 0.18, 47.6)
    assert (tri.line.state, tri.line.isolated, tri.line.n) == ("normal", 0, 3)


def test_triangulation_cell_ratio_is_sent_at_the_precision_it_is_shown() -> None:
    # 1.15 would read 1.1 in the evidence (Python) but 1.2 on screen (Intl): send one decimal.
    stat = CohortStat(KEY, 1733, 312, 0.02)
    tri = triangulate(RULES["INV-04"], [sig(ratio=1.15), sig(ratio=1.04)], stat)
    assert tri.cell.value == 1.1


def test_triangulation_cell_is_na_without_a_radio_step_and_majority_decides() -> None:
    tri = triangulate(
        RULES["INV-01"], [sig(row=3, failures=2), sig(row=3, failures=2), sig()], None
    )
    assert tri.cell.state == "na"
    assert tri.cohort.state == "na"
    assert (tri.line.state, tri.line.isolated) == ("high", 2)
    assert tri.row == 3
    cells = triangulate(RULES["INV-04"], [sig(row=1, cell="high", ratio=2.4)] * 2 + [sig()], None)
    assert (cells.cell.state, cells.row) == ("high", 1)


def test_linked_change_and_agreement() -> None:
    link = linked_change(NOVA_CHANGE, T - 6_900_000)
    assert link is not None
    assert (link.kind, link.owner, link.owner_aggregator_id, link.lead_ms) == (
        "config",
        "aggregator",
        "nova",
        300_000,
    )
    assert change_agrees(link, record())
    other = record()
    other.owner, other.owner_aggregator_id = "soob", None
    assert not change_agrees(link, other)
    assert not change_agrees(None, record())
    assert linked_change(None, T) is None


def test_summary_names_the_scope_change_and_normal_signals() -> None:
    stat = CohortStat(KEY, 1733, 312, 0.02)
    tri = triangulate(RULES["INV-04"], [sig()] * 5, stat)
    summary = summary_for("INV-04", 312, ESIM, tri, linked_change(NOVA_CHANGE, T - 6_900_000))
    assert summary.en.startswith("312 customers got an activation code")
    assert "Only this phone, firmware and SM-DP+ pool are affected." in summary.en
    assert "5 minutes after a linked change: Nova Mobile changed the template." in summary.en
    assert summary.en.endswith("Cells and individual lines look normal.")
    assert "بعد 5 دقائق" in summary.ar
    without = summary_for("INV-04", 312, ESIM, tri, None)
    assert "No deploy or config change in the 4 hours before." in without.en


def test_summary_for_other_rows_says_why() -> None:
    tri = triangulate(RULES["INV-04"], [sig(row=6)] * 5, None)
    assert "a person should look" in summary_for("INV-04", 5, ESIM, tri, None).en


def test_build_facts_for_the_esim_incident() -> None:
    stats = {KEY: CohortStat(KEY, 1733, 312, 0.02)}
    precases = [precase(n, latency=300 + n) for n in range(312)]
    facts = build_facts(
        record(),
        precases,
        [sig() for _ in precases],
        stats[KEY],
        comparison_rows("INV-04", KEY, stats),
        NOVA_CHANGE,
        T + 500,
    )
    assert facts.count == 312
    assert facts.confidence == 0.9
    assert facts.basis == "cohort"
    assert facts.first_seen == T - 6_900_000
    assert facts.detection_latency_ms == 455
    assert facts.linked_change is not None and facts.linked_change.lead_ms == 300_000
    claims = [e.claim.en for e in facts.evidence]
    assert claims[0].startswith("Nova Mobile changed the template, 5 minutes before")
    assert claims[1] == (
        "18.0% of 1,733 activations in this cohort failed their first download; "
        "baseline 2.0% (z = 47.6)"
    )
    assert any(c.startswith("Cells look normal: the worst is 1.2") for c in claims)
    assert claims[-1] == "0 of 312 failures are isolated to a single line"
    claims_ar = [e.claim.ar for e in facts.evidence]
    assert claims_ar[0].endswith("قبل أول عميل متأثر بـ 5 دقائق")
    assert claims_ar[-1] == "0 من 312 حالة فشل محصورة في خط واحد"
    assert len(facts.evidence) <= 8


def test_published_record_serialises_with_placeholders_until_playbooks_run() -> None:
    precases = {
        pc.id: pc for pc in (precase(n, lang="en" if n % 3 == 0 else "ar") for n in range(6))
    }
    rec = record()
    rec.precase_ids = list(precases)
    rec.id, rec.opened_at = "inc_002", T + 500
    rec.facts = build_facts(rec, list(precases.values()), [sig()] * 6, None, [], None, T + 500)
    incident = rec.to_model(precases)
    assert incident.remediation.state == "idle"
    assert incident.remediation.playbook_ids == ["PB-03"]
    assert (incident.remediation.total, incident.remediation.pending) == (6, 6)
    assert incident.notifications.by_language == {"en": 2, "ar": 4}
    assert (incident.count, incident.blast_radius) == (6, 6)
    detail = rec.to_detail(precases)
    assert detail.precase_ids == list(precases)
    assert "precaseIds" not in dump(incident)
    assert dump(detail)["precaseIds"] == list(precases)


def test_expectation_evidence_is_capped_and_ends_with_the_overdue_claim() -> None:
    failures = [("esim.download", f"f{k}", T + k) for k in range(10)]
    items = expectation_evidence("INV-04", "code-1", T, T + 600_000, failures)
    assert len(items) == MAX_PRECASE_EVIDENCE
    assert items[0].event_id == "code-1"
    assert items[0].claim.en == "Activation code issued"
    assert items[1].claim.en == "eSIM download failed"
    assert items[-1].claim.en == "No completed download within 10 minutes"
    assert items[-1].ts == T + 600_000


def test_failures_before_the_trigger_are_not_evidence() -> None:
    items = expectation_evidence("INV-01", "p", T, T + 60_000, [("session", "old", T - 1)])
    assert [i.claim.en for i in items] == ["Payment captured", "No order created within 60 seconds"]


def test_silent_evidence() -> None:
    items = silent_evidence(T - 86_400_000, "c1", T, "r1", 3)
    assert [i.event_id for i in items] == ["c1", "r1"]
    assert items[1].claim.en == "7-day usage: attached on 3 days, 0 data sessions"
    assert silent_evidence(None, None, T, "r1", 3)[0].event_id == "r1"


@pytest.mark.parametrize(
    ("n", "text"),
    [
        (1, "يوم واحد"),
        (2, "يومين"),
        (3, "3 أيام"),
        (10, "10 أيام"),
        (11, "11 يومًا"),
        (30, "30 يومًا"),
    ],
)
def test_days_agree_with_their_number_in_arabic(n: int, text: str) -> None:
    assert days_ar(n) == text


@pytest.mark.parametrize(
    ("n", "text"),
    [
        (1, "عميل واحد"),
        (2, "عميلان"),
        (5, "5 عملاء"),
        (37, "37 عميلًا"),
        (100, "100 عميل"),
        (103, "103 عملاء"),
        (312, "312 عميلًا"),
    ],
)
def test_customers_agree_with_their_number_in_arabic(n: int, text: str) -> None:
    assert customers_ar(n) == text


def test_arabic_summaries_and_evidence_read_as_formal_agreement() -> None:
    tri = triangulate(RULES["INV-04"], [sig()] * 5, CohortStat(KEY, 1733, 312, 0.02))
    summary = summary_for("INV-04", 312, ESIM, tri, None)
    assert summary.ar.startswith("312 عميلًا استلموا رمز التفعيل")
    overdue = expectation_evidence("INV-01", "e1", T, T + 60_000, [])[-1]
    assert overdue.claim.ar == "لم يُنشأ طلب خلال 60 ثانية"
    rollup = silent_evidence(None, None, T, None, 1)[-1]
    assert rollup.claim.ar == "استخدام 7 أيام: متصل يوم واحد، ولا توجد أي جلسة بيانات"
    assert rollup.claim.en == "7-day usage: attached on 1 day, 0 data sessions"
    silent = title_for("SIL-01", {"planFamily": "Data-XL", "apnProfile": "apn-v14"})
    assert "ولا توجد أي جلسة بيانات" in silent.ar


def test_payment_titles_name_the_route_never_a_brand_as_the_cause() -> None:
    title = title_for("INV-01", {"paymentRoute": "Card · PSP-2"})
    assert title.en == "Card payments via PSP-2 captured, no order created"
    assert title.ar.startswith("مدفوعات البطاقات عبر")
    assert "Apple Pay" not in title.en and "gw-route" not in title.en
    assert route_subject("mada · PSP-1")[0] == "Payments via mada · PSP-1"
