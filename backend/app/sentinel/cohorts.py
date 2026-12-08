"""Loops B and D (docs/sentinel/DESIGN.md §5.1, §5.2): cohort rates against seeded baselines
(COH-01 and its INV-01 / SIL-01 siblings), cell health (the COH-03 check attribution uses), the
SIL-01 silent-failure scan and REL-01 change correlation.

Only planted and live events are recorded here: the background feed (`bg-...`) is a noise floor
for the invariants and never counts in a cohort rate (§15 #25). Windows are anchored at `A`, the
time of the latest inject (else `now`), so they don't slide away during the demo.
"""

import math
from collections.abc import Iterable
from dataclasses import dataclass
from statistics import median

from app.domain.types import Localized
from app.sentinel.generator import (
    BASELINE_ESIM_FAILURE,
    BASELINE_NO_ORDER,
    BASELINE_SILENT,
    DAY,
    HOUR,
    MIN,
    CellHealth,
)
from app.sentinel.journeys import Journey
from app.sentinel.models import CohortRow, RuleId, SignalState

LRI, PDI = "⁦", "⁩"  # Arabic: isolate Latin runs so they don't reorder

COHORT_MIN_N = 30
COHORT_RATE_FACTOR = 3.0
COHORT_MIN_Z = 4.0
CELL_RATIO_THRESHOLD = 2.0
CELL_MIN_SESSIONS = 50
PAYMENT_LOOKBACK = 15 * MIN
ESIM_LOOKBACK = 2 * HOUR
SILENT_LOOKBACK = 7 * DAY
CHANGE_LOOKBACK = 4 * HOUR
ORDER_GRACE = MIN  # a capture counts as "no order" only once INV-01's window has passed


def iso(text: str) -> str:
    return f"{LRI}{text}{PDI}"


def zscore(p: float, p0: float, n: int) -> float:
    """(p - p0) / sqrt(p0 (1 - p0) / n): how far a cohort's rate is from its baseline."""
    if n <= 0 or not 0 < p0 < 1:
        return 0.0
    return (p - p0) / math.sqrt(p0 * (1 - p0) / n)


@dataclass(frozen=True, slots=True)
class CohortStat:
    key: str
    n: int
    affected: int
    baseline: float

    @property
    def rate(self) -> float:
        return self.affected / self.n if self.n else 0.0

    @property
    def z(self) -> float:
        return zscore(self.rate, self.baseline, self.n)

    @property
    def bad(self) -> bool:
        """cohortBad: p >= 3 p0, z >= 4, n >= 30 (§5.1)."""
        return (
            self.n >= COHORT_MIN_N
            and self.rate >= COHORT_RATE_FACTOR * self.baseline
            and self.z >= COHORT_MIN_Z
        )


# Records the engine keeps for non-background events ------------------------------------------


@dataclass(slots=True)
class CaptureRecord:
    ts: int
    route: str
    has_order: bool = False


@dataclass(slots=True)
class CodeRecord:
    ts: int
    device_model: str
    firmware: str
    esim_vendor: str
    first_failed: bool = False
    completed: bool = False

    @property
    def key(self) -> str:
        return f"{self.device_model}|{self.firmware}|pool{self.esim_vendor}"


@dataclass(slots=True)
class RollupRecord:
    ts: int
    plan_family: str
    apn_profile: str
    silent: bool

    @property
    def key(self) -> str:
        return f"{self.plan_family}|{self.apn_profile}"


@dataclass(frozen=True, slots=True)
class ChangeRecord:
    change_id: str
    event_id: str
    kind: str  # "deploy" | "config"
    at: int
    owner: str  # "soob" or an aggregator id
    component: str
    scope_dim: str
    scope_value: str
    summary: Localized


def _stats(pairs: Iterable[tuple[str, bool]], baseline: float) -> dict[str, CohortStat]:
    counts: dict[str, list[int]] = {}
    for key, affected in pairs:
        n_affected = counts.setdefault(key, [0, 0])
        n_affected[0] += 1
        n_affected[1] += affected
    return {k: CohortStat(k, n, a, baseline) for k, (n, a) in counts.items()}


def payment_stats(
    captures: Iterable[CaptureRecord], anchor: int, now: int
) -> dict[str, CohortStat]:
    """INV-01's cohort: share of captures in [A - 15 min, A] with no order, per payment route."""
    window = (c for c in captures if anchor - PAYMENT_LOOKBACK <= c.ts <= anchor)
    pairs = ((c.route, not c.has_order and c.ts + ORDER_GRACE <= now) for c in window)
    return _stats(pairs, BASELINE_NO_ORDER)


def esim_stats(codes: Iterable[CodeRecord], anchor: int) -> dict[str, CohortStat]:
    """COH-01: first-attempt download failure rate of codes issued in [A - 2 h, A]."""
    window = (c for c in codes if anchor - ESIM_LOOKBACK <= c.ts <= anchor)
    return _stats(((c.key, c.first_failed) for c in window), BASELINE_ESIM_FAILURE)


def silent_stats(rollups: Iterable[RollupRecord], anchor: int) -> dict[str, CohortStat]:
    """SIL-01's cohort: share of a plan/APN cohort's rollups in [A - 7 d, A] that are silent."""
    window = (r for r in rollups if anchor - SILENT_LOOKBACK <= r.ts <= anchor)
    return _stats(((r.key, r.silent) for r in window), BASELINE_SILENT)


# Cells (the COH-03 check) ---------------------------------------------------------------------


def cell_ratio(cell_id: str, cells: dict[str, CellHealth]) -> float:
    """This cell's session-failure rate over the median of its region's other cells."""
    cell = cells.get(cell_id)
    if cell is None:
        return 0.0
    others = [c.failure_rate for c in cells.values() if c.region == cell.region and c != cell]
    base = median(others) if others else 0.0
    return cell.failure_rate / base if base > 0 else 0.0


def cell_state(cell_id: str, cells: dict[str, CellHealth]) -> SignalState:
    """cellBad: >= 2x the region's other cells, with >= 50 sessions in the last hour."""
    cell = cells.get(cell_id)
    if cell is None or cell.sessions_per_hour < CELL_MIN_SESSIONS:
        return "normal"
    return "high" if cell_ratio(cell_id, cells) >= CELL_RATIO_THRESHOLD else "normal"


# SIL-01 ---------------------------------------------------------------------------------------


def is_silent(journey: Journey) -> bool:
    """Paying for data, attached, zero sessions for 7 days, on a line at least 7 days old."""
    if journey.rollup_at is None or journey.rollup_window_start is None:
        return False
    return (
        journey.sessions_7d == 0
        and journey.attach_days_7d >= 1
        and journey.bundle_active
        and journey.charged_at is not None
        and journey.charged_at >= journey.rollup_window_start
        and journey.line_since <= journey.rollup_at - SILENT_LOOKBACK
    )


def silent_scan(journeys: Iterable[Journey]) -> list[Journey]:
    """The slow pass's SIL-01 scan over journeys that have a usage rollup."""
    return [j for j in journeys if is_silent(j)]


# REL-01 ---------------------------------------------------------------------------------------


def correlate_change(
    changes: Iterable[ChangeRecord], cohort: dict[str, str], first_seen: int
) -> ChangeRecord | None:
    """The newest deploy/config change scoped to one of the cohort's dimensions, in the 4 h
    before `first_seen`."""
    matches = [
        c
        for c in changes
        if cohort.get(c.scope_dim) == c.scope_value
        and first_seen - CHANGE_LOOKBACK <= c.at <= first_seen
    ]
    return max(matches, key=lambda c: c.at, default=None)


# Cohort comparison rows -----------------------------------------------------------------------


def _row(label: Localized, stat: CohortStat | None, mine: bool, baseline: float) -> CohortRow:
    n = stat.n if stat else 0
    affected = stat.affected if stat else 0
    rate = round(affected / n, 4) if n else 0.0
    return CohortRow(
        label=label, n=n, affected=affected, rate=rate, baseline=baseline, is_incident_cohort=mine
    )


def _merge(key: str, stats: Iterable[CohortStat], baseline: float) -> CohortStat | None:
    items = list(stats)
    if not items:
        return None
    return CohortStat(key, sum(s.n for s in items), sum(s.affected for s in items), baseline)


def pool_label(vendor: str) -> str:
    """The SM-DP+ profile pool an eSIM was issued from: "SM-DP+ pool B"."""
    return f"SM-DP+ pool {vendor}"


def _esim_label(model_fw: str, vendor: str) -> Localized:
    return Localized(
        en=f"{model_fw} · {pool_label(vendor)}", ar=f"{iso(model_fw)} · {iso(pool_label(vendor))}"
    )


def esim_comparison(key: str, stats: dict[str, CohortStat]) -> list[CohortRow]:
    """The incident cohort, its one-dimension siblings, other phones on the same pool, and
    every other activation."""
    model, firmware, vendor_token = key.split("|")
    vendor = vendor_token.removeprefix("pool")
    p0 = BASELINE_ESIM_FAILURE
    rows = [_row(_esim_label(f"{model} · {firmware}", vendor), stats.get(key), True, p0)]
    used = {key}
    for same_firmware in (True, False):  # the pool sibling first, then the firmware sibling
        for other_key, stat in sorted(stats.items()):
            m, f, v = other_key.split("|")
            if other_key in used or m != model:
                continue
            if (f == firmware) if same_firmware else (v == vendor_token):
                label = _esim_label(f"{m} · {f}", v.removeprefix("pool"))
                rows.append(_row(label, stat, False, p0))
                used.add(other_key)
    same_vendor = [s for k, s in stats.items() if k not in used and k.endswith(f"|{vendor_token}")]
    other_phones = _merge("other-phones", same_vendor, p0)
    if other_phones:
        label = Localized(
            en=f"Other phones · {pool_label(vendor)}",
            ar=f"جوالات أخرى · {iso(pool_label(vendor))}",
        )
        rows.append(_row(label, other_phones, False, p0))
        used |= {s.key for s in same_vendor}
    rest = _merge("rest", (s for k, s in stats.items() if k not in used), p0)
    if rest:
        label = Localized(en="Other eSIM activations", ar="تفعيلات شرائح إلكترونية أخرى")
        rows.append(_row(label, rest, False, p0))
    return rows


def payment_comparison(key: str, stats: dict[str, CohortStat]) -> list[CohortRow]:
    def label(route: str) -> Localized:
        letter = route.removeprefix("gw-route-")
        return Localized(en=f"Gateway route {letter}", ar=f"مسار الدفع {iso(letter)}")

    rows = [_row(label(key), stats.get(key), True, BASELINE_NO_ORDER)]
    rows += [
        _row(label(k), s, False, BASELINE_NO_ORDER) for k, s in sorted(stats.items()) if k != key
    ]
    return rows


def silent_comparison(key: str, stats: dict[str, CohortStat]) -> list[CohortRow]:
    def label(k: str) -> Localized:
        text = k.replace("|", " · ")
        return Localized(en=text, ar=iso(text))

    rows = [_row(label(key), stats.get(key), True, BASELINE_SILENT)]
    rows += [
        _row(label(k), s, False, BASELINE_SILENT) for k, s in sorted(stats.items()) if k != key
    ]
    return rows


def comparison_rows(rule_id: RuleId, key: str, stats: dict[str, CohortStat]) -> list[CohortRow]:
    match rule_id:
        case "INV-04" | "COH-01" | "INV-05":
            return esim_comparison(key, stats) if key.count("|") == 2 else []
        case "INV-01":
            return payment_comparison(key, stats)
        case "SIL-01":
            return silent_comparison(key, stats)
    return []
