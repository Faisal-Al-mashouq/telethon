import pytest

from app.l1.tools import TOOL_NAMES, CaseTools, tool_specs

ORDER = "ORD-77812"  # the chat customer's eSIM order: scenario 5, Nova


@pytest.fixture
def tools() -> CaseTools:
    return CaseTools(scenario_id=5, order_id=ORDER)


def test_the_tools_are_the_l1_agents_read_only_tools() -> None:
    assert TOOL_NAMES == (
        "logfire.query_traces",
        "logfire.query_logs",
        "logfire.query_metrics",
        "orders.read",
        "payments.read",
        "operator.status",
        "deploys.recent",
        "runbooks.search",
    )
    assert [s["name"] for s in tool_specs()] == list(TOOL_NAMES)


def test_the_trace_shows_the_failing_span_with_ids(tools: CaseTools) -> None:
    r = tools.run("logfire.query_traces", {"order": ORDER})
    assert not r.error
    assert r.ref == "trace:4f9c2e7a1b0d8e63"
    assert r.signal
    assert "nova.get_esim_status" in r.finding
    assert "nova-api" in r.finding
    spans = r.data["spans"]
    assert len(spans) == 5
    assert spans[-1]["ref"] == "span:4f9c2e7a1b0d8e63/e"


def test_a_tool_only_reads_this_cases_order(tools: CaseTools) -> None:
    for name in ("logfire.query_traces", "orders.read", "payments.read"):
        r = tools.run(name, {"order": "ORD-70001"})
        assert r.error, name
        assert "not this case's order" in r.finding


def test_logs_are_filtered_by_service_and_limited(tools: CaseTools) -> None:
    r = tools.run("logfire.query_logs", {"service": "soob-esim", "window": 60, "limit": 1})
    assert not r.error
    assert r.signal
    lines = r.data["lines"]
    assert len(lines) == 1
    assert lines[0]["level"] == "error"
    assert "profile_state=CONFIRMED" in lines[0]["message"]
    assert lines[0]["ref"].startswith("log:4f9c2e7a:")
    assert r.ref == lines[0]["ref"]


def test_a_healthy_service_has_no_errors_in_its_logs(tools: CaseTools) -> None:
    r = tools.run("logfire.query_logs", {"service": "soob-orders", "window": 60})
    assert not r.error
    assert not r.signal
    assert "no errors" in r.finding


def test_an_unknown_service_is_an_error_that_lists_the_known_ones(tools: CaseTools) -> None:
    r = tools.run("logfire.query_logs", {"service": "billing"})
    assert r.error
    assert "nova-api" in r.finding


def test_the_scenarios_telemetry_stops_at_the_aggregators_api(tools: CaseTools) -> None:
    # Soob sees its own services and its calls to Nova's API, never the inside of Nova.
    assert tools.services == ["soob-api", "soob-orders", "nova-api", "soob-esim"]
    assert tools.run("logfire.query_logs", {"service": "nova-smdp"}).error


def test_the_scenarios_metric_shows_the_spike(tools: CaseTools) -> None:
    r = tools.run(
        "logfire.query_metrics",
        {"service": "soob-esim", "metric": "install_failures", "window": 60},
    )
    assert not r.error
    assert r.signal
    assert r.ref == "metric:soob-esim/install_failures"
    assert r.data["latest"] == 12
    assert len(r.data["points"]) == 20


def test_other_metrics_are_healthy_unless_the_service_failed(tools: CaseTools) -> None:
    healthy = tools.run("logfire.query_metrics", {"service": "soob-esim", "metric": "error_rate"})
    failing = tools.run("logfire.query_metrics", {"service": "nova-api", "metric": "error_rate"})
    assert not healthy.signal
    assert failing.signal
    assert failing.data["latest"] > healthy.data["latest"]


def test_orders_and_payments_read_the_seeded_records(tools: CaseTools) -> None:
    order = tools.run("orders.read", {"order": ORDER})
    assert order.ref == ORDER
    assert "ACTIVATION_PENDING" in order.finding
    payment = tools.run("payments.read", {"order": ORDER})
    assert payment.ref == "pay_3e7a90c41b58d2"
    assert "287.50 SAR" in payment.finding


def test_operator_status_is_seeded_for_the_scenarios_operator(tools: CaseTools) -> None:
    nova = tools.run("operator.status", {"operator": "nova"})
    assert nova.signal
    assert "degraded" in nova.finding
    assert nova.ref.startswith("status:nova@")
    assert nova.args == {"operator": "nova"}
    rawabi = tools.run("operator.status", {"operator": "rawabi"})
    assert not rawabi.signal
    assert "operational" in rawabi.finding
    assert tools.run("operator.status", {"operator": "acme"}).error


def test_no_tool_description_says_aggregator() -> None:
    assert not [s["name"] for s in tool_specs() if "aggregator" in str(s).lower()]


def test_recent_deploys_filter_by_service_and_age(tools: CaseTools) -> None:
    none = tools.run("deploys.recent", {"service": "soob-esim", "hours": 24})
    assert not none.error
    assert not none.signal
    assert "No soob-esim deploys" in none.finding
    week = tools.run("deploys.recent", {"hours": 168})
    assert week.signal
    assert week.ref == "dep-api-1192"


def test_runbook_search_finds_the_matching_runbook(tools: CaseTools) -> None:
    r = tools.run("runbooks.search", {"query": "eSIM profile not released"})
    assert r.ref == "RB-ESIM-07"
    assert r.signal
    miss = tools.run("runbooks.search", {"query": "zzz"})
    assert not miss.signal
    assert miss.ref == "runbooks:none"


def test_unknown_tools_and_bad_arguments_are_errors_not_exceptions(tools: CaseTools) -> None:
    assert tools.run("shell.exec", {"cmd": "rm -rf /"}).error
    assert tools.run("logfire.query_logs", {}).error
    assert tools.run("logfire.query_logs", {"service": "soob-esim", "limit": "lots"}).error


def test_window_and_limit_are_clamped(tools: CaseTools) -> None:
    r = tools.run("logfire.query_logs", {"service": "soob-esim", "window": 99999, "limit": 500})
    assert r.args == {"service": "soob-esim", "window": 240, "limit": 10}


def test_a_falling_metric_says_so() -> None:
    bundle = CaseTools(scenario_id=3, order_id=ORDER)
    r = bundle.run(
        "logfire.query_metrics", {"service": "soob-events", "metric": "bundle_confirmations"}
    )
    assert "falling" in r.finding


def test_info_only_logs_still_show_what_they_say() -> None:
    data = CaseTools(scenario_id=7, order_id=ORDER)
    r = data.run("logfire.query_logs", {"service": "soob-api", "window": 120})
    assert not r.signal
    assert "dual SIM" in r.finding
