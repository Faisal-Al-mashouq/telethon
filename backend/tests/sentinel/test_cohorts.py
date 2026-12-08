import pytest

from app.domain.types import Localized
from app.sentinel.cohorts import (
    CaptureRecord,
    ChangeRecord,
    CodeRecord,
    CohortStat,
    RollupRecord,
    cell_ratio,
    cell_state,
    comparison_rows,
    correlate_change,
    esim_stats,
    is_silent,
    payment_stats,
    silent_scan,
    silent_stats,
    zscore,
)
from app.sentinel.generator import DAY, HOUR, MIN, CellHealth
from app.sentinel.journeys import Journey
from tests.sentinel.conftest import T0


def test_zscore_matches_the_design_numbers() -> None:
    assert round(zscore(312 / 1733, 0.02, 1733), 1) == 47.6
    assert round(zscore(1.0, 0.001, 37), 1) == 192.3
    assert zscore(0.5, 0.0, 10) == 0.0


@pytest.mark.parametrize(
    ("n", "affected", "bad"),
    [
        (1733, 312, True),
        (400, 8, False),  # at baseline
        (29, 29, False),  # too few
        (100, 5, False),  # 5% < 3 x 2%
        (30, 2, False),  # 6.7% >= 3 x 2% but z = 1.8
    ],
)
def test_cohort_bad_needs_rate_z_and_n(n: int, affected: int, bad: bool) -> None:
    assert CohortStat("k", n, affected, 0.02).bad is bad


def test_payment_stats_count_captures_without_order_in_the_anchored_window() -> None:
    a = T0
    captures = [CaptureRecord(a - 5 * MIN, "Card · PSP-2") for _ in range(37)]
    captures += [CaptureRecord(a - 5 * MIN, "mada · PSP-1", has_order=True) for _ in range(68)]
    captures.append(CaptureRecord(a - 20 * MIN, "Card · PSP-2"))  # before the window
    captures.append(CaptureRecord(a - 10_000, "mada · PSP-1"))  # its 60 s haven't passed
    stats = payment_stats(captures, a, now=a)
    assert (stats["Card · PSP-2"].n, stats["Card · PSP-2"].affected) == (37, 37)
    assert stats["Card · PSP-2"].bad
    assert (stats["mada · PSP-1"].n, stats["mada · PSP-1"].affected) == (69, 0)


def test_esim_stats_are_first_attempt_failures_per_device_cohort() -> None:
    codes = [
        CodeRecord(T0 - HOUR, "Galaxy A56 5G", "A566BXXS6CZK2", "B", first_failed=i < 312)
        for i in range(1733)
    ]
    codes += [
        CodeRecord(T0 - HOUR, "Galaxy A56 5G", "A566BXXS6CZK2", "A", first_failed=i < 8)
        for i in range(400)
    ]
    codes.append(
        CodeRecord(T0 - 3 * HOUR, "Galaxy A56 5G", "A566BXXS6CZK2", "B", first_failed=True)
    )
    stats = esim_stats(codes, T0)
    defect = stats["Galaxy A56 5G|A566BXXS6CZK2|poolB"]
    assert (defect.n, defect.affected, round(defect.rate, 2)) == (1733, 312, 0.18)
    assert defect.bad
    assert not stats["Galaxy A56 5G|A566BXXS6CZK2|poolA"].bad


def test_silent_stats_per_plan_and_apn() -> None:
    rollups = [RollupRecord(T0, "Data-XL", "apn-v14", silent=i < 412) for i in range(430)]
    rollups += [RollupRecord(T0, "Data-XL", "apn-v13", silent=False) for _ in range(1170)]
    stats = silent_stats(rollups, T0)
    assert stats["Data-XL|apn-v14"].bad
    assert stats["Data-XL|apn-v14"].affected == 412
    assert not stats["Data-XL|apn-v13"].bad


def cells(rates: dict[str, float], n: int = 600) -> dict[str, CellHealth]:
    return {c: CellHealth(c, "Riyadh", r, n) for c, r in rates.items()}


def test_cell_ratio_against_the_median_of_the_regions_other_cells() -> None:
    table = cells({"RUH-01": 0.03, "RUH-02": 0.01, "RUH-03": 0.012, "RUH-04": 0.011})
    assert cell_ratio("RUH-01", table) == pytest.approx(0.03 / 0.011)
    assert cell_state("RUH-01", table) == "high"
    assert cell_state("RUH-02", table) == "normal"
    assert cell_state("XXX-99", table) == "normal"


def test_a_quiet_cell_is_never_bad() -> None:
    table = cells({"RUH-01": 0.03, "RUH-02": 0.01, "RUH-03": 0.01}, n=40)
    assert cell_state("RUH-01", table) == "normal"


def silent_journey(journey: Journey, **changes: object) -> Journey:
    journey.sessions_7d = 0
    journey.attach_days_7d = 2
    journey.rollup_at = T0
    journey.rollup_window_start = T0 - 7 * DAY
    journey.charged_at = T0 - 2 * DAY
    journey.line_since = T0 - 30 * DAY
    for key, value in changes.items():
        setattr(journey, key, value)
    return journey


def test_silent_line_paying_attached_no_sessions(journey: Journey) -> None:
    assert is_silent(silent_journey(journey))
    assert silent_scan([journey]) == [journey]


@pytest.mark.parametrize(
    "changes",
    [
        {"sessions_7d": 3},
        {"attach_days_7d": 0},
        {"bundle_active": False},
        {"charged_at": T0 - 8 * DAY},
        {"line_since": T0 - 3 * DAY},
        {"rollup_at": None},
    ],
)
def test_not_silent(journey: Journey, changes: dict[str, object]) -> None:
    assert not is_silent(silent_journey(journey, **changes))


def change(at: int, dim: str = "esimVendor", value: str = "B", cid: str = "c") -> ChangeRecord:
    summary = Localized(en="x", ar="y")
    return ChangeRecord(cid, f"e-{cid}", "config", at, "nova", "comp", dim, value, summary)


def test_rel01_picks_the_newest_matching_change_in_the_4_h_before() -> None:
    cohort = {"deviceModel": "Galaxy A56 5G", "firmware": "A566BXXS6CZK2", "esimVendor": "B"}
    first_seen = T0
    changes = [
        change(T0 - 2 * HOUR, cid="old"),
        change(T0 - HOUR, cid="new"),
        change(T0 - 30 * MIN, dim="esimVendor", value="A", cid="other-vendor"),
        change(T0 - 5 * HOUR, cid="too-old"),
        change(T0 + MIN, cid="after"),
    ]
    picked = correlate_change(changes, cohort, first_seen)
    assert picked is not None and picked.change_id == "new"
    assert correlate_change([changes[3]], cohort, first_seen) is None


def test_esim_comparison_rows() -> None:
    stats = {
        "Galaxy A56 5G|A566BXXS6CZK2|poolB": CohortStat(
            "Galaxy A56 5G|A566BXXS6CZK2|poolB", 1733, 312, 0.02
        ),
        "Galaxy A56 5G|A566BXXS6CZK2|poolA": CohortStat(
            "Galaxy A56 5G|A566BXXS6CZK2|poolA", 400, 8, 0.02
        ),
        "Galaxy A56 5G|A566BXXS6CZJ1|poolB": CohortStat(
            "Galaxy A56 5G|A566BXXS6CZJ1|poolB", 350, 7, 0.02
        ),
        "iPhone 17|iOS 27.1|poolB": CohortStat("iPhone 17|iOS 27.1|poolB", 600, 12, 0.02),
        "iPhone 16|iOS 27.1|poolB": CohortStat("iPhone 16|iOS 27.1|poolB", 500, 10, 0.02),
        "iPhone 16|iOS 27.1|poolA": CohortStat("iPhone 16|iOS 27.1|poolA", 600, 12, 0.02),
    }
    rows = comparison_rows("INV-04", "Galaxy A56 5G|A566BXXS6CZK2|poolB", stats)
    assert [(r.label.en, r.n, r.affected, r.is_incident_cohort) for r in rows] == [
        ("Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool B", 1733, 312, True),
        ("Galaxy A56 5G · A566BXXS6CZK2 · SM-DP+ pool A", 400, 8, False),
        ("Galaxy A56 5G · A566BXXS6CZJ1 · SM-DP+ pool B", 350, 7, False),
        ("Other phones · SM-DP+ pool B", 1100, 22, False),
        ("Other eSIM activations", 600, 12, False),
    ]
    assert rows[0].rate == 0.18
    assert rows[0].label.ar == "⁦Galaxy A56 5G · A566BXXS6CZK2⁩ · ⁦SM-DP+ pool B⁩"


def test_payment_and_silent_comparison_rows() -> None:
    stats = {
        "Card · PSP-2": CohortStat("Card · PSP-2", 37, 37, 0.001),
        "mada · PSP-1": CohortStat("mada · PSP-1", 68, 0, 0.001),
    }
    rows = comparison_rows("INV-01", "Card · PSP-2", stats)
    assert [(r.label.en, r.rate) for r in rows] == [
        ("Card · PSP-2", 1.0),
        ("mada · PSP-1", 0.0),
    ]
    silent = {"Data-XL|apn-v14": CohortStat("Data-XL|apn-v14", 430, 412, 0.005)}
    assert comparison_rows("SIL-01", "Data-XL|apn-v14", silent)[0].label.en == "Data-XL · apn-v14"
