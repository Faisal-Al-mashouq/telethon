"""All of the backend's configuration, read once from the process environment.

The variables are listed, with placeholders, in the repo's .env.example.
"""

import math
import os
from collections.abc import Mapping
from dataclasses import dataclass, field
from functools import cache
from typing import Annotated

from fastapi import Depends, Request

from app.domain.content import content


class SettingsError(ValueError):
    """A variable is set to something the backend can't run with."""


@dataclass(frozen=True)
class Settings:
    # The one browser origin allowed to call the API (CORS).
    frontend_origin: str = "http://localhost:3100"
    # Bearer token -> the aggregator it acts as. Empty: the aggregator routes reject every call.
    aggregator_tokens: Mapping[str, str] = field(default_factory=dict)
    # How often the server's clock advances the demo.
    tick_seconds: float = 1.0


def _origin(raw: str) -> str:
    origin = raw.strip().rstrip("/")
    if not origin.startswith(("http://", "https://")):
        raise SettingsError("FRONTEND_ORIGIN must start with http:// or https://")
    return origin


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


def _tick_seconds(raw: str) -> float:
    try:
        seconds = float(raw)
    except ValueError:
        raise SettingsError("TICK_SECONDS must be a number of seconds") from None
    if not math.isfinite(seconds) or seconds <= 0:
        raise SettingsError("TICK_SECONDS must be greater than 0")
    return seconds


def load_settings(env: Mapping[str, str] | None = None) -> Settings:
    """Settings from `env` (the process environment by default). Unset or blank means default."""
    env = os.environ if env is None else env
    defaults = Settings()
    origin = env.get("FRONTEND_ORIGIN", "").strip()
    tokens = env.get("AGGREGATOR_TOKENS", "").strip()
    tick = env.get("TICK_SECONDS", "").strip()
    return Settings(
        frontend_origin=_origin(origin) if origin else defaults.frontend_origin,
        aggregator_tokens=_aggregator_tokens(tokens) if tokens else {},
        tick_seconds=_tick_seconds(tick) if tick else defaults.tick_seconds,
    )


@cache
def get_settings() -> Settings:
    """The process's settings, read on first use."""
    return load_settings()


def app_settings(request: Request) -> Settings:
    """The settings the running app was created with."""
    return request.app.state.settings


SettingsDep = Annotated[Settings, Depends(app_settings)]
