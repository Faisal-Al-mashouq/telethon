import pytest

from app.sentinel.attribution import Attribution, Signals, attribute, confidence, owner_token
from app.sentinel.invariants import RULES
from app.sentinel.models import SignalState

INV01, INV04, SIL01 = RULES["INV-01"], RULES["INV-04"], RULES["SIL-01"]


def signals(
    cell: SignalState = "normal", cohort: bool = False, failures: int = 0, apn: bool = False
) -> Signals:
    return Signals(cell=cell, cohort_bad=cohort, line_failures=failures, apn_reject=apn)


def test_row1_cell_high_cohort_normal_is_the_operator_network() -> None:
    assert attribute(signals("high", failures=5, apn=True), INV04, "nova") == Attribution(
        1, "operator", "cell"
    )


def test_row2_cohort_high_goes_to_the_step_owner() -> None:
    assert attribute(signals("na", cohort=True), INV01, "sahab") == Attribution(2, "soob", "cohort")
    assert attribute(signals(cohort=True, failures=3), INV04, "nova") == Attribution(
        2, "aggregator", "cohort", "nova"
    )
    assert attribute(signals(cohort=True), SIL01, "rawabi") == Attribution(
        2, "aggregator", "cohort", "rawabi"
    )


def test_row3_failure_isolated_to_the_line() -> None:
    assert attribute(signals(failures=2), INV04, "nova") == Attribution(
        3, "aggregator", "line", "nova"
    )
    assert attribute(signals("na", failures=2), INV01, "sahab") == Attribution(3, "soob", "line")


def test_one_failure_is_not_a_bad_line() -> None:
    assert attribute(signals(failures=1), INV04, "nova").row == 6


def test_row4_apn_rejection_goes_to_the_lines_aggregator() -> None:
    assert attribute(signals(apn=True), SIL01, "rawabi") == Attribution(
        4, "aggregator", "config", "rawabi"
    )
    # INV-01's step owner is Soob, but the APN config is still the aggregator's.
    assert attribute(signals("na", apn=True), INV01, "sahab") == Attribution(
        4, "aggregator", "config", "sahab"
    )


def test_row5_cell_and_cohort_both_high_is_unknown() -> None:
    assert attribute(signals("high", cohort=True), INV04, "nova") == Attribution(
        5, "unknown", "none"
    )


def test_row6_no_signal_is_unknown() -> None:
    assert attribute(signals(), INV04, "nova") == Attribution(6, "unknown", "none")


def test_line_bad_requires_cohort_and_cell_normal() -> None:
    assert signals(failures=2).line_bad
    assert not signals(failures=2, cohort=True).line_bad
    assert not signals("high", failures=2).line_bad


@pytest.mark.parametrize(
    ("row", "linked", "affected", "value"),
    [
        (2, True, 37, 0.9),  # payment
        (2, True, 312, 0.9),  # eSIM
        (2, False, 412, 0.75),  # silent
        (2, False, 1, 0.6),
        (1, True, 312, 0.7),
        (5, False, 1, 0.4),
        (6, True, 500, 0.4),
    ],
)
def test_confidence(row: int, linked: bool, affected: int, value: float) -> None:
    assert confidence(row, linked, affected) == value


def test_owner_tokens() -> None:
    assert owner_token("soob", None) == "soob"
    assert owner_token("aggregator", "nova") == "aggregator:nova"
    assert owner_token("unknown", None) == "unknown"
