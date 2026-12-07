import pytest
from fastapi import FastAPI, Request

from app.settings import Settings, SettingsError, app_settings, get_settings, load_settings


def test_defaults_when_nothing_is_set() -> None:
    s = load_settings({})

    assert s.frontend_origin == "http://localhost:3100"
    assert dict(s.aggregator_tokens) == {}
    assert s.tick_seconds == 1.0


def test_reads_every_variable() -> None:
    s = load_settings(
        {
            "FRONTEND_ORIGIN": "https://demo.example.com/",
            "AGGREGATOR_TOKENS": " nova:tok-n , rawabi:tok:r,",
            "TICK_SECONDS": "0.25",
        }
    )

    assert s == Settings(
        frontend_origin="https://demo.example.com",
        aggregator_tokens={"tok-n": "nova", "tok:r": "rawabi"},
        tick_seconds=0.25,
    )


def test_blank_values_fall_back_to_the_defaults() -> None:
    s = load_settings({"FRONTEND_ORIGIN": " ", "AGGREGATOR_TOKENS": "", "TICK_SECONDS": ""})

    assert s == Settings()


@pytest.mark.parametrize(
    ("env", "message"),
    [
        ({"AGGREGATOR_TOKENS": "acme:tok"}, "unknown aggregator 'acme'"),
        ({"AGGREGATOR_TOKENS": "nova"}, "expected <aggregator>:<token>"),
        ({"AGGREGATOR_TOKENS": "nova:"}, "expected <aggregator>:<token>"),
        ({"AGGREGATOR_TOKENS": "nova:same,rawabi:same"}, "used more than once"),
        ({"TICK_SECONDS": "soon"}, "TICK_SECONDS must be a number"),
        ({"TICK_SECONDS": "0"}, "TICK_SECONDS must be greater than 0"),
        ({"TICK_SECONDS": "-1"}, "TICK_SECONDS must be greater than 0"),
        ({"TICK_SECONDS": "inf"}, "TICK_SECONDS must be greater than 0"),
        ({"FRONTEND_ORIGIN": "localhost:3100"}, "FRONTEND_ORIGIN must start with http"),
    ],
)
def test_rejects_invalid_values(env: dict[str, str], message: str) -> None:
    with pytest.raises(SettingsError, match=message):
        load_settings(env)


def test_never_puts_a_token_in_an_error() -> None:
    with pytest.raises(SettingsError) as error:
        load_settings({"AGGREGATOR_TOKENS": "acme:s3cret-value"})

    assert "s3cret" not in str(error.value)


def test_get_settings_reads_the_environment_once(monkeypatch: pytest.MonkeyPatch) -> None:
    get_settings.cache_clear()
    monkeypatch.setenv("TICK_SECONDS", "2")
    first = get_settings()
    monkeypatch.setenv("TICK_SECONDS", "3")

    assert get_settings() is first
    assert first.tick_seconds == 2.0
    get_settings.cache_clear()


def test_a_route_reads_the_settings_the_app_was_created_with() -> None:
    app = FastAPI()
    app.state.settings = Settings(tick_seconds=0.5)

    assert app_settings(Request({"type": "http", "app": app})) is app.state.settings
