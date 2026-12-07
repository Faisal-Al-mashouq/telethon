from app.domain.content import (
    content,
    investigation_ms,
    investigation_seconds,
    make_customer,
    make_order,
)
from app.domain.types import Customer, Order, dump
from tests.story import load_story


def test_content_loads_scenarios_keyed_by_number() -> None:
    scenarios = content().scenarios

    assert sorted(scenarios) == [1, 2, 3, 4, 5, 6, 7]
    assert scenarios[5].verdict.aggregator_id == "nova"
    assert scenarios[5].title.en == "eSIM profile download fails"


def test_content_exposes_the_fixtures_and_constants_the_engine_reads() -> None:
    c = content()

    assert c.aggregators["rawabi"].sla_hours == 6
    assert c.aggregators["nova"].agent_connected is True
    assert c.people["nova-agent"].kind == "agent"
    assert c.assignees == ["layla", "majed", "platform", "payments"]
    assert c.scenario_aggregator[2] == "rawabi"
    assert c.constants.review_sla_minutes == 180
    assert c.constants.current_reviewer == "layla"
    assert c.constants.agent_step_seconds == {"new": 5, "acknowledged": 5, "fixing": 7}
    assert c.constants.reminder_thresholds == [0.5, 0.75, 0.9]
    assert [s.id for s in c.seed_aggregator_cases] == ["AC-1036", "AC-1034", "AC-1031"]


def test_investigation_seconds_is_when_the_last_step_finishes() -> None:
    assert investigation_seconds(5) == 12
    assert investigation_seconds(3) == 14
    assert investigation_seconds(7) == 10


def test_investigation_ms_is_a_whole_number_of_milliseconds() -> None:
    assert investigation_ms(5) == 12_000
    assert isinstance(investigation_ms(5), int)


def test_make_customer_matches_known_generated_customers() -> None:
    assert dump(make_customer(0)) == {
        "id": "g000",
        "name": {"en": "Mohammed Siddiqui", "ar": "محمد صديقي"},
        "phone": "+966550000000",
        "language": "ar",
        "city": {"en": "Riyadh", "ar": "الرياض"},
    }
    assert make_customer(3).language == "en"
    assert make_customer(1).phone == "+966557919311"


def test_make_customer_matches_every_customer_the_story_generated() -> None:
    generated = {
        cid: entry
        for step in load_story()["steps"]
        for cid, entry in step["delta"]
        .get("records", {})
        .get("customers", {})
        .get("set", {})
        .items()
        if cid.startswith("g")
    }

    assert len(generated) == 26  # 2 triggers, spawn 20, spawn 1, spawn 3
    for cid, entry in generated.items():
        assert Customer.model_validate(entry) == make_customer(int(cid[1:]))


def test_make_order_uses_the_scenarios_aggregator_and_product() -> None:
    order = make_order("ORD-71412", "g000", 5)

    assert isinstance(order, Order)
    assert dump(order) == {
        "id": "ORD-71412",
        "customerId": "g000",
        "aggregatorId": "nova",
        "product": {"en": "Nova 5G Unlimited eSIM", "ar": "نوفا 5G بلا حدود (شريحة إلكترونية)"},
        "plainLabel": {"en": "5G unlimited eSIM", "ar": "شريحة إلكترونية 5G بلا حدود"},
        "plainDetail": {
            "en": "Bought yesterday evening · SAR 199",
            "ar": "اشتريتها مساء أمس · 199 ريال",
        },
        "purchasedMinutesAgo": 600,
    }


def test_every_aggregator_has_an_ops_person() -> None:
    """A fix posted by hand is recorded as `<id>-ops`, and postFix only accepts those ids."""
    people = content().people
    for aggregator_id in content().aggregators:
        assert f"{aggregator_id}-ops" in people, aggregator_id


def test_scenario_5_carries_the_comparison_across_aggregators() -> None:
    peers = content().scenarios[5].evidence.peers
    assert peers is not None
    assert [(r.aggregator_id, r.ok, r.total) for r in peers.rows] == [
        ("nova", 0, 23),
        ("rawabi", 27, 28),
        ("sahab", 34, 35),
    ]
    assert content().scenarios[3].evidence.peers is None
