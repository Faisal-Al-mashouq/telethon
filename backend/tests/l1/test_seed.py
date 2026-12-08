import re

from app.domain.content import content
from app.l1.seed import l1_seed
from app.l1.tools import TOOL_NAMES


def test_every_scenario_has_l1_telemetry() -> None:
    assert sorted(l1_seed().scenarios) == sorted(content().scenario_ids)


def test_each_plan_calls_only_known_tools() -> None:
    for scenario_id, s in l1_seed().scenarios.items():
        assert s.plan, scenario_id
        for call in s.plan:
            assert call.tool in TOOL_NAMES, (scenario_id, call.tool)


def test_each_scenarios_main_metric_is_on_a_service_it_knows() -> None:
    for scenario_id, s in l1_seed().scenarios.items():
        evidence = content().scenarios[scenario_id].evidence
        services = {span.service for span in evidence.trace} | {
            line.service for line in evidence.logs
        }
        assert s.metric.service in services, scenario_id


def test_runbooks_form_one_library_with_unique_ids() -> None:
    ids = [r.id for r in l1_seed().runbooks]
    assert len(ids) == len(set(ids))
    assert "RB-ESIM-07" in ids


def test_scenario_5_holds_only_what_soob_can_see_from_its_side() -> None:
    # Soob is a broker: no log lines from inside Nova's eSIM server, and no error code
    # from the phone's own download, which Soob never sees.
    seed = l1_seed().scenarios[5]
    text = seed.model_dump_json()
    for inside_nova in ("nova-smdp", "ES9+", "8.2.6", "AuthenticateClient"):
        assert inside_nova not in text, inside_nova
    services = {call.args["service"] for call in seed.plan if "service" in call.args}
    assert services == {"soob-esim"}


def test_what_l1_reads_calls_them_operators() -> None:
    seed = l1_seed()
    prose = [f"{r.title} {r.snippet}" for r in seed.runbooks]
    for s in seed.scenarios.values():
        if s.aggregator:
            prose.append(s.aggregator.model_dump_json())
        prose += [str(call.args) for call in s.plan]
    assert [p for p in prose if "aggregator" in p.lower()] == []


def test_a_payment_with_a_price_on_the_order_card_charged_that_price() -> None:
    # Hana's eSIM card, her chat and L1's payments.read must name one amount (SAR 287.50 on stage).

    checked = 0
    for scenario_id, s in l1_seed().scenarios.items():
        card = content().scenario_product[scenario_id].plain_detail.en
        price = re.search(r"SAR (\d+(?:\.\d\d)?)", card)
        if price is None or s.payment.state == "NONE":
            continue
        assert s.payment.amount.startswith(f"{float(price.group(1)):.2f} SAR"), scenario_id
        checked += 1
    assert checked >= 3


def test_hanas_esim_payment_is_the_vat_inclusive_price() -> None:
    payment = l1_seed().scenarios[5].payment
    assert payment.amount == "287.50 SAR (250.00 + 37.50 VAT)"
    assert re.fullmatch(r"pay_[0-9a-f]{14}", payment.id)


def test_l1_findings_never_name_a_clock_time() -> None:
    # The reset can happen at any hour: "in the last 3 hours", never "since 09:40".
    text = l1_seed().model_dump_json()
    assert not re.search(r"\b\d\d:\d\d\b", text)
