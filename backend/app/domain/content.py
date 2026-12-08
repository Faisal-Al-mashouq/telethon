"""The demo's content (scenarios, fixtures, people, seed cases), loaded from app/seed/content.json.

That file is generated from the TypeScript (frontend/src/data/contentExport.ts), so content stays
authored in one place. This module also ports `makeCustomer` and `makeOrder` from fixtures.ts.
"""

from functools import cache
from pathlib import Path
from typing import Literal

from pydantic import Field

from app.domain.types import (
    Aggregator,
    CamelModel,
    Channel,
    Customer,
    Locale,
    Localized,
    Order,
    Scenario,
    ScenarioId,
    ScenarioKey,
)

CONTENT_PATH = Path(__file__).parent.parent / "seed" / "content.json"


class Person(CamelModel):
    id: str
    name: Localized
    role: Localized
    kind: Literal["human", "ai", "agent", "system"]


class ScenarioProduct(CamelModel):
    product: Localized
    plain_label: Localized
    plain_detail: Localized


class SeedCase(CamelModel):
    id: str
    scenario_id: ScenarioId
    customer_id: str
    channel: Channel
    opened_minutes_ago: int
    stage: Literal["review", "with_owner", "fixed"]
    incident_id: str | None = None
    approved_minutes_ago: int | None = None
    approved_by: str | None = None
    aggregator_case_id: str | None = None
    # This customer's own words, when the scenario's usual statement would repeat another case's.
    statement: Localized | None = None


class SeedAggregatorCase(CamelModel):
    id: str
    aggregator_id: str
    scenario_id: ScenarioId
    source_case_id: str
    sent_minutes_ago: int
    status: Literal["new", "fixed"]
    fixed_after_minutes: int | None = None
    fixed_by: str | None = None
    reminders_at_minutes_after_send: list[int] | None = None


class FirstName(CamelModel):
    name: Localized
    language: Locale


class GeneratedCustomers(CamelModel):
    """The tables make_customer(n) indexes into."""

    first_names: list[FirstName]
    last_names: list[Localized]
    cities: list[Localized]


class Constants(CamelModel):
    review_sla_minutes: int = Field(alias="REVIEW_SLA_MINUTES")
    current_reviewer: str = Field(alias="CURRENT_REVIEWER")
    portal_aggregator: str = Field(alias="PORTAL_AGGREGATOR")
    demo_otp: str = Field(alias="DEMO_OTP")
    agent_step_seconds: dict[Literal["new", "acknowledged", "fixing"], int] = Field(
        alias="AGENT_STEP_SECONDS"
    )
    reminder_thresholds: list[float] = Field(alias="REMINDER_THRESHOLDS")


class Content(CamelModel):
    scenario_ids: list[ScenarioId]
    scenarios: dict[ScenarioKey, Scenario]
    investigation_seconds: dict[ScenarioKey, int]
    aggregator_ids: list[str]
    aggregators: dict[str, Aggregator]
    scenario_aggregator: dict[ScenarioKey, str]
    scenario_product: dict[ScenarioKey, ScenarioProduct]
    people: dict[str, Person]
    assignees: list[str]
    baseline_customers: list[Customer]
    chat_customer: Customer
    chat_orders: list[Order]
    seed_cases: list[SeedCase]
    seed_aggregator_cases: list[SeedAggregatorCase]
    generated_customers: GeneratedCustomers
    constants: Constants


@cache
def content() -> Content:
    """Loaded once. Treat it as read-only: copy anything you put into DemoData."""
    return Content.model_validate_json(CONTENT_PATH.read_text(encoding="utf-8"))


def investigation_seconds(scenario_id: ScenarioId) -> int | float:
    """Seconds until L1 finishes this scenario's investigation."""
    return content().scenarios[scenario_id].investigation[-1].at


def investigation_ms(scenario_id: ScenarioId) -> int:
    """investigation_seconds in milliseconds, as the whole number every timestamp is."""
    return round(investigation_seconds(scenario_id) * 1000)


def make_customer(n: int) -> Customer:
    """Deterministic generated customer number `n` (0-based), used for triggers and spawns."""
    tables = content().generated_customers
    first = tables.first_names[n % len(tables.first_names)]
    last = tables.last_names[(n * 5 + 3) % len(tables.last_names)]
    digits = str(50_000_000 + (n * 7_919_311) % 49_999_999).rjust(8, "0")
    return Customer(
        id=f"g{n:03d}",
        name=Localized(en=f"{first.name.en} {last.en}", ar=f"{first.name.ar} {last.ar}"),
        phone=f"+9665{digits}",
        language=first.language,
        city=tables.cities[(n * 3) % len(tables.cities)].model_copy(),
    )


def make_order(order_id: str, customer_id: str, scenario_id: ScenarioId) -> Order:
    c = content()
    product = c.scenario_product[scenario_id].model_copy(deep=True)
    return Order(
        id=order_id,
        customer_id=customer_id,
        aggregator_id=c.scenario_aggregator[scenario_id],
        product=product.product,
        plain_label=product.plain_label,
        plain_detail=product.plain_detail,
        purchased_minutes_ago=600,
    )
