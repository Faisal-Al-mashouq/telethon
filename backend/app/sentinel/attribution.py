"""Loop C (docs/sentinel/DESIGN.md §5.1, §5.2): who owns a pre-case's fault, and how sure.

`attribute` is the ordered decision table as a pure function of the pre-case's signals. The owner
never depends on the incident or the linked change (no loop): the step owner resolves to the
pre-case's own aggregator. `confidence` is computed per incident at publish.
"""

from dataclasses import dataclass

from app.sentinel.invariants import Rule
from app.sentinel.models import AttributionBasis, SentinelOwner, SignalState

LINE_FAILURES_BAD = 2
CONFIDENCE_BASE = 0.60
CONFIDENCE_LINKED_CHANGE = 0.15
CONFIDENCE_LARGE_COHORT = 0.15
CONFIDENCE_CELL_DEGRADED = -0.20
CONFIDENCE_NO_SIGNAL = 0.40
LARGE_COHORT = 30


@dataclass(frozen=True, slots=True)
class Signals:
    cell: SignalState  # "na" for rules with no radio part
    cohort_bad: bool
    line_failures: int  # failures of the same step on this line/EID
    apn_reject: bool

    @property
    def line_bad(self) -> bool:
        """Isolated to the line: >= 2 failures of one step, cohort and cell normal (§15 #9)."""
        return (
            self.line_failures >= LINE_FAILURES_BAD and not self.cohort_bad and self.cell != "high"
        )


@dataclass(frozen=True, slots=True)
class Attribution:
    row: int  # 1..6
    owner: SentinelOwner
    basis: AttributionBasis
    owner_aggregator_id: str | None = None


def _step_owner(rule: Rule, aggregator_id: str) -> tuple[SentinelOwner, str | None]:
    if rule.step_owner == "soob":
        return "soob", None
    return "aggregator", aggregator_id


def attribute(signals: Signals, rule: Rule, aggregator_id: str) -> Attribution:
    """The first matching row of the decision table wins."""
    cell_high = signals.cell == "high"
    if cell_high and not signals.cohort_bad:
        return Attribution(1, "operator", "cell")
    if not cell_high and signals.cohort_bad:
        return Attribution(2, *_owner_basis(rule, aggregator_id, "cohort"))
    if not cell_high and signals.line_bad:
        return Attribution(3, *_owner_basis(rule, aggregator_id, "line"))
    if not cell_high and signals.apn_reject:
        return Attribution(4, "aggregator", "config", aggregator_id)
    if cell_high and signals.cohort_bad:
        return Attribution(5, "unknown", "none")
    return Attribution(6, "unknown", "none")


def _owner_basis(
    rule: Rule, aggregator_id: str, basis: AttributionBasis
) -> tuple[SentinelOwner, AttributionBasis, str | None]:
    owner, owner_aggregator_id = _step_owner(rule, aggregator_id)
    return owner, basis, owner_aggregator_id


def owner_token(owner: SentinelOwner, owner_aggregator_id: str | None) -> str:
    """`soob`, `operator`, `unknown` or `aggregator:<id>` (§5.3)."""
    return f"aggregator:{owner_aggregator_id}" if owner == "aggregator" else owner


def confidence(row: int, linked_change_agrees: bool, affected: int) -> float:
    """0.60 base, +0.15 linked change, +0.15 for >= 30 affected, -0.20 if the cell is degraded,
    clamped to [0.30, 0.95]; row 6 (no signal) is fixed at 0.40."""
    if row == 6:
        return CONFIDENCE_NO_SIGNAL
    value = CONFIDENCE_BASE
    if linked_change_agrees:
        value += CONFIDENCE_LINKED_CHANGE
    if affected >= LARGE_COHORT:
        value += CONFIDENCE_LARGE_COHORT
    if row in (1, 5):
        value += CONFIDENCE_CELL_DEGRADED
    return round(min(0.95, max(0.30, value)), 2)
