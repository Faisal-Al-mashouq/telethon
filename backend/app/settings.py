"""All of the backend's configuration, read once from the process environment.

The variables are listed, with placeholders, in the repo's .env.example.
"""

import math
import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import cache
from pathlib import Path
from typing import Annotated, Literal, get_args
from urllib.parse import urlsplit

from fastapi import Depends, Request

from app.domain.content import content


class SettingsError(ValueError):
    """A variable is set to something the backend can't run with."""


Environment = Literal["development", "production"]
LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]

# Production tokens must be at least this long; the example file's `change-me` ones never pass.
MIN_PRODUCTION_TOKEN = 24
PLACEHOLDER = "change-me"
# Origins a production server still accepts over plain http, when FRONTEND_ORIGIN names one
# explicitly: a page served from the viewer's own machine, such as the front end's production
# build run locally against the production image. Only that machine's browser can be that origin.
LOOPBACK_HOSTS = frozenset({"localhost", "127.0.0.1", "::1"})


@dataclass(frozen=True)
class Settings:
    # The browser origins allowed to call the API (CORS), separated by commas: the same front end
    # opened as localhost, 127.0.0.1 or the laptop's LAN address (a phone on the same network).
    frontend_origin: str = "http://localhost:3100"
    # Bearer token -> the aggregator it acts as. Empty: the aggregator routes reject every call.
    aggregator_tokens: Mapping[str, str] = field(default_factory=dict)
    # How often the server's clock advances the demo.
    tick_seconds: float = 1.0
    # production also refuses unsafe settings and hides the API docs.
    environment: Environment = "development"
    log_level: LogLevel = "INFO"
    # Where the demo's state survives a restart. None keeps it in memory only.
    state_file: Path | None = None
    # A stream closes after this long, and the browser's EventSource reconnects.
    stream_max_seconds: float = 300.0
    # Uvicorn's worker count from WEB_CONCURRENCY. The state lives in one process, so only 1 works.
    web_concurrency: int = 1
    # L0, the customer chat assistant: any OpenAI-compatible chat API. No key keeps L0 rule-based.
    l0_base_url: str = "https://api.groq.com/openai/v1"
    l0_api_key: str = field(default="", repr=False)
    l0_model: str = "openai/gpt-oss-120b"
    # Sentinel's value metric: SAR saved per customer contact avoided (a labelled assumption).
    # 6.59 is the pitch deck's figure, so the stage's 309 avoided contacts read SAR 2,036.
    sentinel_cost_per_contact_sar: float = 6.59

    def __post_init__(self) -> None:
        if self.environment == "production":
            _check_production(self)

    @property
    def frontend_origins(self) -> tuple[str, ...]:
        return tuple(o for o in (e.strip() for e in self.frontend_origin.split(",")) if o)


def _check_production(s: Settings) -> None:
    """Refuses settings that are fine on a laptop but unsafe on a server. Never echoes a token."""
    if not s.aggregator_tokens:
        raise SettingsError(
            "AGGREGATOR_TOKENS must name at least one aggregator in production; "
            "without one the aggregator API refuses every call"
        )
    for token, aggregator_id in s.aggregator_tokens.items():
        if PLACEHOLDER in token.lower():
            raise SettingsError(
                f"AGGREGATOR_TOKENS: {aggregator_id}'s token is a placeholder; "
                "set a real secret in production"
            )
        if len(token) < MIN_PRODUCTION_TOKEN:
            raise SettingsError(
                f"AGGREGATOR_TOKENS: {aggregator_id}'s token is shorter than "
                f"{MIN_PRODUCTION_TOKEN} characters"
            )
    for raw in s.frontend_origins:
        origin = urlsplit(raw)
        if origin.scheme != "https" and not (
            origin.scheme == "http" and origin.hostname in LOOPBACK_HOSTS
        ):
            raise SettingsError(
                "FRONTEND_ORIGIN must be https in production (plain http only for localhost)"
            )


def _origin(raw: str) -> str:
    """One origin, or several separated by commas, each without a trailing slash."""
    origins = [o.strip().rstrip("/") for o in raw.split(",") if o.strip()]
    for origin in origins:
        if not origin.startswith(("http://", "https://")):
            raise SettingsError("FRONTEND_ORIGIN must start with http:// or https://")
    return ",".join(origins)


def _aggregator_tokens(raw: str) -> dict[str, str]:
    """`nova:<token>,rawabi:<token>` -> {token: aggregator id}. Errors never echo a token."""
    known = content().aggregator_ids
    tokens: dict[str, str] = {}
    for n, entry in enumerate((e.strip() for e in raw.split(",")), start=1):
        if not entry:
            continue
        aggregator_id, _, token = entry.partition(":")
        aggregator_id, token = aggregator_id.strip(), token.strip()
        if not aggregator_id or not token:
            raise SettingsError(
                f"AGGREGATOR_TOKENS entry {n}: expected <aggregator>:<token>, separated by commas"
            )
        if aggregator_id not in known:
            raise SettingsError(
                f"AGGREGATOR_TOKENS entry {n}: unknown aggregator {aggregator_id!r} "
                f"(known: {', '.join(known)})"
            )
        if token in tokens:
            raise SettingsError(f"AGGREGATOR_TOKENS entry {n}: token used more than once")
        tokens[token] = aggregator_id
    return tokens


def _positive_seconds(name: str, raw: str) -> float:
    try:
        seconds = float(raw)
    except ValueError:
        raise SettingsError(f"{name} must be a number of seconds") from None
    if not math.isfinite(seconds) or seconds <= 0:
        raise SettingsError(f"{name} must be greater than 0")
    return seconds


def _positive_amount(name: str, raw: str) -> float:
    try:
        amount = float(raw)
    except ValueError:
        raise SettingsError(f"{name} must be a number") from None
    if not math.isfinite(amount) or amount <= 0:
        raise SettingsError(f"{name} must be greater than 0")
    return amount


def _environment(raw: str) -> Environment:
    value = raw.lower()
    if value == "development":
        return "development"
    if value == "production":
        return "production"
    raise SettingsError("ENVIRONMENT must be development or production")


def _log_level(raw: str) -> LogLevel:
    levels: tuple[LogLevel, ...] = get_args(LogLevel)
    for level in levels:
        if raw.upper() == level:
            return level
    raise SettingsError(f"LOG_LEVEL must be one of {', '.join(levels)}")


def _web_concurrency(raw: str) -> int:
    try:
        workers = int(raw)
    except ValueError:
        raise SettingsError("WEB_CONCURRENCY must be a whole number") from None
    if workers < 1:
        raise SettingsError("WEB_CONCURRENCY must be 1 or more")
    return workers


def _l0_base_url(raw: str) -> str:
    url = raw.rstrip("/")
    if not url.startswith(("http://", "https://")):
        raise SettingsError("L0_BASE_URL must start with http:// or https://")
    return url


def load_settings(env: Mapping[str, str] | None = None) -> Settings:
    """Settings from `env` (the process environment by default). Unset or blank means default."""
    env = os.environ if env is None else env
    defaults = Settings()

    def var(name: str) -> str:
        return env.get(name, "").strip()

    origin, tokens, tick = var("FRONTEND_ORIGIN"), var("AGGREGATOR_TOKENS"), var("TICK_SECONDS")
    environment, log_level, state_file = var("ENVIRONMENT"), var("LOG_LEVEL"), var("STATE_FILE")
    stream_max, workers = var("STREAM_MAX_SECONDS"), var("WEB_CONCURRENCY")
    l0_base_url, l0_model = var("L0_BASE_URL"), var("L0_MODEL")
    cost = var("SENTINEL_COST_PER_CONTACT_SAR")
    if not origin and environment.lower() == "production":
        # The default is the local dev server's origin, which a deployed front end never is.
        raise SettingsError("FRONTEND_ORIGIN must be set in production")
    return Settings(
        frontend_origin=_origin(origin) if origin else defaults.frontend_origin,
        aggregator_tokens=_aggregator_tokens(tokens) if tokens else {},
        tick_seconds=(_positive_seconds("TICK_SECONDS", tick) if tick else defaults.tick_seconds),
        environment=_environment(environment) if environment else defaults.environment,
        log_level=_log_level(log_level) if log_level else defaults.log_level,
        state_file=Path(state_file) if state_file else None,
        stream_max_seconds=(
            _positive_seconds("STREAM_MAX_SECONDS", stream_max)
            if stream_max
            else defaults.stream_max_seconds
        ),
        web_concurrency=_web_concurrency(workers) if workers else defaults.web_concurrency,
        l0_base_url=_l0_base_url(l0_base_url) if l0_base_url else defaults.l0_base_url,
        l0_api_key=var("L0_API_KEY"),
        l0_model=l0_model or defaults.l0_model,
        sentinel_cost_per_contact_sar=(
            _positive_amount("SENTINEL_COST_PER_CONTACT_SAR", cost)
            if cost
            else defaults.sentinel_cost_per_contact_sar
        ),
    )


@cache
def get_settings() -> Settings:
    """The process's settings, read on first use."""
    return load_settings()


def app_settings(request: Request) -> Settings:
    """The settings the running app was created with."""
    return request.app.state.settings


SettingsDep = Annotated[Settings, Depends(app_settings)]
