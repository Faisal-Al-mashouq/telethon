import pytest

from app.privacy import mask_name, mask_phone


@pytest.mark.parametrize(
    ("name", "masked"),
    [
        ("Hana Yousef", "H••• Y."),
        ("هناء يوسف", "ه••• ي."),  # noqa: RUF001
        ("Faisal", "F•••"),
        ("  ", ""),
        ("  Abdullah   bin  Al-Harbi ", "A••• A."),
    ],
)
def test_mask_name_keeps_the_first_letter_and_the_last_name_initial(name: str, masked: str) -> None:
    assert mask_name(name) == masked


def test_mask_name_counts_a_letter_outside_the_basic_plane_as_one() -> None:
    assert mask_name("𝒜lice 𝒵ed") == "𝒜••• 𝒵."  # noqa: RUF001


@pytest.mark.parametrize(
    ("phone", "masked"),
    [
        ("+966552147731", "+966 5• ••• ••31"),
        ("0552147731", "+966 0• ••• ••31"),
        ("+966 55 214 7731", "+966 5• ••• ••31"),
    ],
)
def test_mask_phone_keeps_the_country_code_the_first_digit_and_the_last_two(
    phone: str, masked: str
) -> None:
    assert mask_phone(phone) == masked


def test_mask_phone_ignores_digits_that_are_not_ascii() -> None:
    # JavaScript's \d matches only 0-9, so Arabic-Indic digits are dropped as separators are.
    assert mask_phone("+966552147731٣") == "+966 5• ••• ••31"
