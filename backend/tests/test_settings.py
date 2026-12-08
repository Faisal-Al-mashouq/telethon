from pathlib import Path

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


GOOD_TOKEN = "n" * 24
PROD = {
    "ENVIRONMENT": "production",
    "FRONTEND_ORIGIN": "https://caserelay.example.com",
    "AGGREGATOR_TOKENS": f"nova:{GOOD_TOKEN},rawabi:{'r' * 40}",
}


def test_operational_defaults() -> None:
    s = load_settings({})

    assert s.environment == "development"
    assert s.log_level == "INFO"
    assert s.state_file is None
    assert s.stream_max_seconds == 300.0
    assert s.web_concurrency == 1


def test_reads_the_operational_variables(tmp_path: Path) -> None:
    s = load_settings(
        {
            "ENVIRONMENT": " Development ",
            "LOG_LEVEL": "debug",
            "STATE_FILE": str(tmp_path / "state.json"),
            "STREAM_MAX_SECONDS": "30",
            "WEB_CONCURRENCY": "1",
        }
    )

    assert (s.environment, s.log_level, s.state_file, s.stream_max_seconds) == (
        "development",
        "DEBUG",
        tmp_path / "state.json",
        30.0,
    )


@pytest.mark.parametrize(
    ("env", "message"),
    [
        ({"ENVIRONMENT": "staging"}, "ENVIRONMENT must be development or production"),
        ({"LOG_LEVEL": "LOUD"}, "LOG_LEVEL must be one of"),
        ({"STREAM_MAX_SECONDS": "x"}, "STREAM_MAX_SECONDS must be a number"),
        ({"STREAM_MAX_SECONDS": "0"}, "STREAM_MAX_SECONDS must be greater than 0"),
        ({"WEB_CONCURRENCY": "two"}, "WEB_CONCURRENCY must be a whole number"),
        ({"WEB_CONCURRENCY": "0"}, "WEB_CONCURRENCY must be 1 or more"),
    ],
)
def test_rejects_invalid_operational_values(env: dict[str, str], message: str) -> None:
    with pytest.raises(SettingsError, match=message):
        load_settings(env)


def test_development_accepts_the_example_placeholders() -> None:
    s = load_settings({"AGGREGATOR_TOKENS": "nova:change-me-nova,rawabi:change-me-rawabi"})

    assert set(s.aggregator_tokens.values()) == {"nova", "rawabi"}


def test_production_accepts_real_tokens_and_an_https_origin() -> None:
    s = load_settings(PROD)

    assert s.environment == "production"
    assert s.aggregator_tokens[GOOD_TOKEN] == "nova"


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"AGGREGATOR_TOKENS": f"nova:{GOOD_TOKEN}-CHANGE-ME"}, "nova's token is a placeholder"),
        ({"AGGREGATOR_TOKENS": "rawabi:s3cret-but-short"}, "rawabi's token is shorter than 24"),
        ({"FRONTEND_ORIGIN": "http://caserelay.example.com"}, "FRONTEND_ORIGIN must be https"),
        ({"FRONTEND_ORIGIN": "http://localhost.evil.example"}, "FRONTEND_ORIGIN must be https"),
        ({"FRONTEND_ORIGIN": "http://127.0.0.1.nip.io:3100"}, "FRONTEND_ORIGIN must be https"),
    ],
)
def test_production_refuses_to_start_with_unsafe_values(
    change: dict[str, str], message: str
) -> None:
    with pytest.raises(SettingsError, match=message) as error:
        load_settings({**PROD, **change})

    assert "s3cret" not in str(error.value)


@pytest.mark.parametrize(
    "origin",
    ["http://localhost:3100", "http://localhost", "http://127.0.0.1:3100", "http://[::1]:3100"],
)
def test_production_allows_a_loopback_http_origin(origin: str) -> None:
    assert load_settings({**PROD, "FRONTEND_ORIGIN": origin}).frontend_origin == origin


@pytest.mark.parametrize(
    ("unset", "message"),
    [
        ("FRONTEND_ORIGIN", "FRONTEND_ORIGIN must be set in production"),
        ("AGGREGATOR_TOKENS", "AGGREGATOR_TOKENS must name at least one aggregator in production"),
    ],
)
def test_production_needs_an_origin_and_a_token_set_explicitly(unset: str, message: str) -> None:
    with pytest.raises(SettingsError, match=message):
        load_settings({**PROD, unset: ""})
    with pytest.raises(SettingsError, match=message):
        load_settings({k: v for k, v in PROD.items() if k != unset})


def test_production_needs_a_token_however_settings_are_built() -> None:
    with pytest.raises(SettingsError, match="AGGREGATOR_TOKENS must name at least one"):
        Settings(environment="production", frontend_origin="https://caserelay.example.com")


def test_production_rules_hold_however_settings_are_built() -> None:
    with pytest.raises(SettingsError, match="placeholder"):
        Settings(environment="production", aggregator_tokens={"change-me-nova": "nova"})


def test_l0_is_rule_based_until_a_key_is_set() -> None:
    s = load_settings({})

    assert s.l0_api_key == ""
    assert s.l0_base_url == "https://api.groq.com/openai/v1"
    assert s.l0_model == "openai/gpt-oss-120b"


def test_reads_the_l0_model_settings() -> None:
    s = load_settings(
        {
            "L0_BASE_URL": "https://llm.example.com/v1/",
            "L0_API_KEY": " sk-test ",
            "L0_MODEL": "some/model",
        }
    )

    assert (s.l0_base_url, s.l0_api_key, s.l0_model) == (
        "https://llm.example.com/v1",
        "sk-test",
        "some/model",
    )


def test_rejects_an_l0_url_without_a_scheme() -> None:
    with pytest.raises(SettingsError, match="L0_BASE_URL"):
        load_settings({"L0_BASE_URL": "llm.example.com"})


def test_never_shows_the_l0_key_in_the_settings_repr() -> None:
    assert "sk-secret" not in repr(load_settings({"L0_API_KEY": "sk-secret"}))


def test_sentinel_cost_per_contact_defaults_to_the_deck_value_and_reads_the_environment() -> None:
    # SAR 6.59 is the pitch deck's cost per contact: 309 avoided reads SAR 2,036 on the stage.
    assert load_settings({}).sentinel_cost_per_contact_sar == 6.59
    s = load_settings({"SENTINEL_COST_PER_CONTACT_SAR": "40"})
    assert s.sentinel_cost_per_contact_sar == 40.0


@pytest.mark.parametrize("raw", ["0", "-5", "lots", "nan"])
def test_sentinel_cost_per_contact_must_be_positive(raw: str) -> None:
    with pytest.raises(SettingsError, match="SENTINEL_COST_PER_CONTACT_SAR"):
        load_settings({"SENTINEL_COST_PER_CONTACT_SAR": raw})


def test_accepts_several_frontend_origins() -> None:
    # The same front end opened as localhost, 127.0.0.1 or the laptop's LAN address (a phone).
    s = load_settings(
        {"FRONTEND_ORIGIN": "http://localhost:3700, http://127.0.0.1:3700/,http://192.168.1.5:3700"}
    )

    assert s.frontend_origins == (
        "http://localhost:3700",
        "http://127.0.0.1:3700",
        "http://192.168.1.5:3700",
    )


def test_one_origin_is_a_list_of_one() -> None:
    assert Settings().frontend_origins == ("http://localhost:3100",)


def test_production_checks_every_origin() -> None:
    with pytest.raises(SettingsError, match="https"):
        load_settings({**PROD, "FRONTEND_ORIGIN": "https://demo.example.com,http://10.0.0.2:3000"})


def test_every_origin_must_be_a_web_origin() -> None:
    with pytest.raises(SettingsError, match="http"):
        load_settings({"FRONTEND_ORIGIN": "http://localhost:3700,ftp://x"})
