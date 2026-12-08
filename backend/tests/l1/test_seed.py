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
