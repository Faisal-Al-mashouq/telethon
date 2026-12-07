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
