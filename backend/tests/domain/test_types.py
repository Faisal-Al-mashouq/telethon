import pytest
from pydantic import ValidationError

from app.domain.types import DemoData, Localized, ThreadMessage, dump
from tests.story import expected_states, load_story


def test_initial_demo_data_round_trips_through_the_models() -> None:
    initial = load_story()["initial"]

    assert dump(DemoData.model_validate(initial)) == initial


def test_every_story_state_round_trips_through_the_models() -> None:
    for i, state in enumerate(expected_states(load_story())):
        assert dump(DemoData.model_validate(state)) == state, f"step {i}"


def test_record_maps_keep_their_insertion_order() -> None:
    initial = load_story()["initial"]

    dumped = dump(DemoData.model_validate(initial))

    assert list(dumped["cases"]) == list(initial["cases"])
    assert list(dumped["customers"]) == list(initial["customers"])


def test_python_field_names_and_camel_case_aliases_both_validate() -> None:
    by_alias = ThreadMessage.model_validate(
        {"id": "1", "at": 5, "from": "soob", "author": "layla", "body": {"en": "a", "ar": "b"}}
    )
    by_name = ThreadMessage(
        id="1", at=5, from_="soob", author="layla", body=Localized(en="a", ar="b")
    )

    assert by_alias == by_name
    assert dump(by_name) == {
        "id": "1",
        "at": 5,
        "from": "soob",
        "author": "layla",
        "body": {"en": "a", "ar": "b"},
    }


def test_unknown_fields_are_rejected() -> None:
    with pytest.raises(ValidationError):
        Localized.model_validate({"en": "a", "ar": "b", "fr": "c"})
