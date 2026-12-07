"""Masks personal data in what staff and partners see: a port of frontend/src/lib/mask.ts."""

import re

DOT = "•"
# JavaScript's \d is ASCII only; Python's matches every script's digits unless told otherwise.
_NOT_DIGIT = re.compile(r"[^0-9]")


def mask_name(name: str) -> str:
    """ "Hana Yousef" -> "H••• Y.", "هناء يوسف" -> "ه••• ي."."""  # noqa: RUF002
    parts = name.split()
    if not parts:
        return ""
    # Python strings index by code point, as Array.from does in the TypeScript.
    first = f"{parts[0][0]}{DOT * 3}"
    if len(parts) == 1:
        return first
    return f"{first} {parts[-1][0]}."


def mask_phone(phone: str) -> str:
    """ "+966552147731" -> "+966 5• ••• ••31"."""
    digits = _NOT_DIGIT.sub("", phone)
    national = digits[3:] if digits.startswith("966") else digits
    return f"+966 {national[:1]}{DOT} {DOT * 3} {DOT * 2}{national[-2:]}"
