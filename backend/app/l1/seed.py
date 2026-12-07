"""L1's extra seed telemetry (app/l1/seed.json): orders, payments, deploys, runbooks,
aggregator status and a scripted tool plan per scenario. Traces, logs and the metric come from the
scenarios themselves."""

from functools import cache
from pathlib import Path
from typing import Literal

from app.domain.types import CamelModel, ScenarioKey

SEED_PATH = Path(__file__).with_name("seed.json")


class MetricName(CamelModel):
    service: str
    name: str


class OrderRecord(CamelModel):
    state: str
    steps: list[str]
    detail: str


class PaymentRecord(CamelModel):
    id: str
    state: str
    amount: str
    detail: str


class AggregatorStatus(CamelModel):
    state: Literal["operational", "degraded", "down"]
    detail: str
    error_rate: str


class Deploy(CamelModel):
    id: str
    service: str
    version: str
    minutes_ago: int
    note: str


class Runbook(CamelModel):
    id: str
    title: str
    tags: list[str]
    snippet: str


class PlannedCall(CamelModel):
    tool: str
    args: dict[str, str | int]


class ScenarioSeed(CamelModel):
    metric: MetricName
    order: OrderRecord
    payment: PaymentRecord
    aggregator: AggregatorStatus | None = None
    deploys: list[Deploy]
    runbooks: list[Runbook]
    # The tools the rigged L1 calls, in order. "{order}" stands for the case's order ID.
    plan: list[PlannedCall]


class L1Seed(CamelModel):
    about: str | None = None
    scenarios: dict[ScenarioKey, ScenarioSeed]

    @property
    def runbooks(self) -> list[Runbook]:
        """Every scenario's runbooks: one library, searched as a whole."""
        return [r for s in self.scenarios.values() for r in s.runbooks]


@cache
def l1_seed() -> L1Seed:
    return L1Seed.model_validate_json(SEED_PATH.read_text(encoding="utf-8"))
