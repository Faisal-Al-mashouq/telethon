"""Reads the golden story the TypeScript engine recorded (frontend/src/data/engineStory.ts).

`apply_delta` is a port of `applyDelta` in frontend/src/data/storyDelta.ts: each step's expected
state is the previous expected state with that step's delta applied.
"""

import json
from functools import cache
from pathlib import Path
from typing import Any

STORY_PATH = Path(__file__).parent / "golden" / "story.json"
RECORD_KEYS = ("customers", "orders", "cases", "incidents", "aggregatorCases")

Json = Any


@cache
def _story_text() -> str:
    return STORY_PATH.read_text(encoding="utf-8")


def load_story() -> dict[str, Json]:
    """A fresh copy every call, so a test can't change what the next one sees."""
    return json.loads(_story_text())


def apply_delta(prev: dict[str, Json], delta: dict[str, Json]) -> dict[str, Json]:
    """Surviving ids keep their place, new ids are appended in the delta's order."""
    nxt = {**prev, **delta.get("replace", {})}
    for key, change in delta.get("records", {}).items():
        entries = dict(prev[key])
        for entry_id in change["remove"]:
            entries.pop(entry_id, None)
        entries.update(change["set"])
        nxt[key] = entries
    return nxt


def expected_states(story: dict[str, Json]) -> list[dict[str, Json]]:
    """The state after each step, rebuilt from the deltas."""
    states = []
    state = story["initial"]
    for step in story["steps"]:
        state = apply_delta(state, step["delta"])
        states.append(state)
    return states


def first_difference(actual: Json, expected: Json, path: str = "$") -> str | None:
    """The first path where two JSON values differ, with both values, or None when equal."""
    if isinstance(actual, dict) and isinstance(expected, dict):
        for key in expected:
            if key not in actual:
                return f"{path}.{key}: missing, expected {_short(expected[key])}"
            found = first_difference(actual[key], expected[key], f"{path}.{key}")
            if found:
                return found
        for key in actual:
            if key not in expected:
                return f"{path}.{key}: unexpected {_short(actual[key])}"
        return None
    if isinstance(actual, list) and isinstance(expected, list):
        for i, (a, e) in enumerate(zip(actual, expected, strict=False)):
            found = first_difference(a, e, f"{path}[{i}]")
            if found:
                return found
        if len(actual) != len(expected):
            return f"{path}: length {len(actual)}, expected {len(expected)}"
        return None
    if type(actual) is bool or type(expected) is bool:
        same = type(actual) is type(expected) and actual == expected
    else:
        same = actual == expected
    return None if same else f"{path}: {_short(actual)} != expected {_short(expected)}"


def _short(value: Json) -> str:
    text = json.dumps(value, ensure_ascii=False)
    return text if len(text) <= 200 else text[:200] + "…"
