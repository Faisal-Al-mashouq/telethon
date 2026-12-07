"""L1's read-only tools over one case's fake Soob telemetry.

Each tool takes narrow inputs (an ID, a service, a time window) and returns a small result with an
ID (`ref`) the verdict can cite, a one-line finding for the console, and whether it found something
worth citing (`signal`). Bad input is an error result, never an exception, so a model can recover.

The data is rigged: the scenario's trace, logs and metric from app/seed/content.json, plus
app/l1/seed.json. A real deployment would put Logfire, the order and payment services and the
aggregators' APIs behind these same signatures.
"""

from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from app.domain.content import content
from app.domain.types import ScenarioId
from app.l1.seed import ScenarioSeed, l1_seed


@dataclass(frozen=True)
class ToolResult:
    tool: str
    args: dict[str, Any]
    ref: str
    finding: str
    signal: bool = False
    error: bool = False
    data: dict[str, Any] = field(default_factory=dict)


class BadArgs(ValueError):
    pass


@dataclass(frozen=True)
class Param:
    kind: type
    required: bool = False
    default: int | None = None
    low: int = 0
    high: int = 0

    def parse(self, name: str, value: Any) -> Any:
        if value is None:
            if self.required:
                raise BadArgs(f"{name} is required")
            return self.default
        if self.kind is str:
            if not isinstance(value, str) or not value.strip():
                raise BadArgs(f"{name} must be a non-empty string")
            return value.strip()
        if isinstance(value, bool) or not isinstance(value, int | str):
            raise BadArgs(f"{name} must be a whole number")
        try:
            number = int(value)
        except ValueError:
            raise BadArgs(f"{name} must be a whole number") from None
        return min(max(number, self.low), self.high)


def _req() -> Param:
    return Param(str, required=True)


WINDOW = Param(int, default=60, low=5, high=240)

PARAMS: dict[str, dict[str, Param]] = {
    "logfire.query_traces": {"order": _req()},
    "logfire.query_logs": {
        "service": _req(),
        "window": WINDOW,
        "limit": Param(int, default=5, low=1, high=10),
    },
    "logfire.query_metrics": {"service": _req(), "metric": _req(), "window": WINDOW},
    "orders.read": {"order": _req()},
    "payments.read": {"order": _req()},
    "aggregator.status": {"aggregator": _req()},
    "deploys.recent": {"service": Param(str), "hours": Param(int, default=24, low=1, high=168)},
    "runbooks.search": {"query": _req()},
}
TOOL_NAMES: tuple[str, ...] = tuple(PARAMS)

DESCRIPTIONS = {
    "logfire.query_traces": "The order's distributed trace: every span, its service and status.",
    "logfire.query_logs": "Log lines for one service over the last `window` minutes, worst first.",
    "logfire.query_metrics": (
        "One metric for one service over `window` minutes. Try `error_rate` on any service, or "
        "the scenario's own metric."
    ),
    "orders.read": "The order record and its provisioning steps.",
    "payments.read": "The order's charge, refund or wallet entry.",
    "aggregator.status": "The aggregator's own status API (nova, rawabi or sahab).",
    "deploys.recent": "Soob deploys in the last `hours`, optionally for one service.",
    "runbooks.search": "Search the fault runbooks by keywords or an error code.",
}


def tool_specs() -> list[dict[str, Any]]:
    """The tools as the model sees them."""
    specs = []
    for name, params in PARAMS.items():
        args = {
            arg: (
                f"{p.kind.__name__}, required"
                if p.required
                else f"{p.kind.__name__}, optional"
                + (f", default {p.default}, {p.low}-{p.high}" if p.kind is int else "")
            )
            for arg, p in params.items()
        }
        specs.append({"name": name, "description": DESCRIPTIONS[name], "args": args})
    return specs


LEVEL_RANK = {"error": 0, "warn": 1, "info": 2}


def _fmt(n: float) -> str:
    return f"{n:g}" if n == int(n) else f"{n:.1f}"


class CaseTools:
    """The tools, scoped to one case: its scenario's telemetry and its one order."""

    def __init__(self, scenario_id: ScenarioId, order_id: str) -> None:
        self.scenario = content().scenarios[scenario_id]
        self.seed: ScenarioSeed = l1_seed().scenarios[scenario_id]
        self.scenario_id = scenario_id
        self.order_id = order_id
        self.aggregator_id = content().scenario_aggregator[scenario_id]
        ev = self.scenario.evidence
        self.trace_id = ev.trace_id
        services = [s.service for s in ev.trace] + [line.service for line in ev.logs]
        self.services = list(dict.fromkeys([*services, self.seed.metric.service]))
        self.failing = {s.service for s in ev.trace if s.status == "error"}
        self._tools: dict[str, Callable[[dict[str, Any]], ToolResult]] = {
            "logfire.query_traces": self._traces,
            "logfire.query_logs": self._logs,
            "logfire.query_metrics": self._metrics,
            "orders.read": self._order,
            "payments.read": self._payment,
            "aggregator.status": self._aggregator,
            "deploys.recent": self._deploys,
            "runbooks.search": self._runbooks,
        }

    def run(self, name: str, args: dict[str, Any]) -> ToolResult:
        if name not in PARAMS:
            return ToolResult(
                name, {}, "error", f"unknown tool; use one of {', '.join(TOOL_NAMES)}", error=True
            )
        try:
            parsed = {k: p.parse(k, args.get(k)) for k, p in PARAMS[name].items()}
            parsed = {k: v for k, v in parsed.items() if v is not None}
            return self._tools[name](parsed)
        except BadArgs as e:
            return ToolResult(name, dict(args), "error", str(e), error=True)

    # ------------------------------------------------------------------ helpers

    def _check_order(self, args: dict[str, Any]) -> None:
        if args["order"] != self.order_id:
            raise BadArgs(f"{args['order']} is not this case's order ({self.order_id})")

    def _check_service(self, service: str) -> None:
        if service not in self.services:
            raise BadArgs(f"unknown service {service}; known: {', '.join(self.services)}")

    # ------------------------------------------------------------------ tools

    def _traces(self, args: dict[str, Any]) -> ToolResult:
        self._check_order(args)
        spans = self.scenario.evidence.trace
        errors = [s for s in spans if s.status == "error"]
        if errors:
            e = errors[0]
            finding = f"{len(spans)} spans, {len(errors)} failing: {e.name} on {e.service}" + (
                f" ({e.note})" if e.note else ""
            )
        else:
            notes = "; ".join(f"{s.name}: {s.note}" for s in spans if s.note)
            finding = f"{len(spans)} spans, all ok" + (f" · {notes}" if notes else "")
        return ToolResult(
            "logfire.query_traces",
            args,
            f"trace:{self.trace_id}",
            finding,
            signal=True,
            data={
                "traceId": self.trace_id,
                "spans": [
                    {
                        "ref": f"span:{self.trace_id}/{s.id}",
                        "name": s.name,
                        "service": s.service,
                        "status": s.status,
                        "durationMs": s.duration_ms,
                        **({"note": s.note} if s.note else {}),
                    }
                    for s in spans
                ],
            },
        )

    def _logs(self, args: dict[str, Any]) -> ToolResult:
        service, window, limit = args["service"], args["window"], args["limit"]
        self._check_service(service)
        lines = [
            (i, line)
            for i, line in enumerate(self.scenario.evidence.logs)
            if line.service == service
        ]
        lines.sort(key=lambda p: (LEVEL_RANK[p[1].level], p[1].offset_ms))
        shown = [
            {
                "ref": f"log:{self.trace_id[:8]}:{i}",
                "level": line.level,
                "service": line.service,
                "message": line.message,
            }
            for i, line in lines[:limit]
        ]
        bad = [line for _, line in lines if line.level != "info"]
        if bad:
            errors = sum(1 for line in bad if line.level == "error")
            warns = len(bad) - errors
            counts = ", ".join(
                f"{n} {label}" for n, label in ((errors, "error"), (warns, "warn")) if n
            )
            finding = f"{counts} in {window} min: {bad[0].message}"
        else:
            finding = f"no errors or warnings in {window} min" + (
                f" · {lines[-1][1].message}" if lines else ""
            )
        return ToolResult(
            "logfire.query_logs",
            args,
            shown[0]["ref"] if shown else f"logs:{service}:none",
            finding,
            signal=bool(bad),
            data={"service": service, "windowMinutes": window, "lines": shown},
        )

    def _metrics(self, args: dict[str, Any]) -> ToolResult:
        service, metric, window = args["service"], args["metric"], args["window"]
        self._check_service(service)
        main = self.seed.metric
        if (service, metric) == (main.service, main.name):
            m = self.scenario.evidence.metric
            points, unit, label, spike = m.points, m.unit, m.label.en, m.spike_from
        else:
            points, unit, label, spike = (
                self._error_rate(service),
                "%",
                f"{metric} on {service}",
                None,
            )
            if service in self.failing:
                spike = 12
        step = window / len(points)
        latest = points[-1]
        if spike is None:
            finding = f"{label}: steady around {_fmt(sum(points) / len(points))} {unit}, no spike"
        else:
            base = sum(points[:spike]) / spike
            ago = round((len(points) - spike) * step)
            trend = "rising" if latest >= base else "falling"
            finding = f"{label}: {_fmt(base)} → {_fmt(latest)} {unit}, {trend} since {ago} min ago"
        return ToolResult(
            "logfire.query_metrics",
            args,
            f"metric:{service}/{metric}",
            finding,
            signal=spike is not None,
            data={
                "service": service,
                "metric": metric,
                "unit": unit,
                "stepMinutes": round(step, 1),
                "points": points,
                "latest": latest,
            },
        )

    def _error_rate(self, service: str) -> list[float]:
        """A made-up error rate: flat and low, or climbing from point 12 on a failing service."""
        seed = sum(map(ord, service))
        flat = [round(0.1 + ((seed + i * 7) % 5) / 20, 2) for i in range(20)]
        if service not in self.failing:
            return flat
        return [*flat[:12], 8.0, 17.0, 26.0, 31.0, 35.0, 37.0, 38.0, 38.0]

    def _order(self, args: dict[str, Any]) -> ToolResult:
        self._check_order(args)
        o = self.seed.order
        product = content().scenario_product[self.scenario_id].product.en
        return ToolResult(
            "orders.read",
            args,
            self.order_id,
            f"{product}: {o.state} · {o.detail}",
            signal=True,
            data={"order": self.order_id, "product": product, "state": o.state, "steps": o.steps},
        )

    def _payment(self, args: dict[str, Any]) -> ToolResult:
        self._check_order(args)
        p = self.seed.payment
        return ToolResult(
            "payments.read",
            args,
            p.id,
            f"{p.amount} {p.state} · {p.detail}",
            signal=p.state != "NONE",
            data={"payment": p.id, "state": p.state, "amount": p.amount},
        )

    def _aggregator(self, args: dict[str, Any]) -> ToolResult:
        agg_id = args["aggregator"].lower()
        aggregators = content().aggregators
        if agg_id not in aggregators:
            raise BadArgs(f"unknown aggregator {agg_id}; known: {', '.join(aggregators)}")
        name = aggregators[agg_id].name.en
        status = self.seed.aggregator if agg_id == self.aggregator_id else None
        if status is None:
            state, detail, rate = "operational", "no open incident", "normal"
        else:
            state, detail, rate = status.state, status.detail, status.error_rate
        return ToolResult(
            "aggregator.status",
            {"aggregator": agg_id},
            f"status:{agg_id}@latest",
            f"{name}: {state} · {detail}",
            signal=state != "operational",
            data={"aggregator": agg_id, "state": state, "detail": detail, "errorRate": rate},
        )

    def _deploys(self, args: dict[str, Any]) -> ToolResult:
        service, hours = args.get("service"), args["hours"]
        if service is not None:
            self._check_service(service)
        deploys = [
            d
            for d in self.seed.deploys
            if d.minutes_ago <= hours * 60 and (service is None or d.service == service)
        ]
        deploys.sort(key=lambda d: d.minutes_ago)
        scope = f"{service} deploys" if service else "deploys"
        if not deploys:
            return ToolResult(
                "deploys.recent", args, "deploys:none", f"No {scope} in {hours} h", data={}
            )
        d = deploys[0]
        more = f" (+{len(deploys) - 1} more)" if len(deploys) > 1 else ""
        return ToolResult(
            "deploys.recent",
            args,
            d.id,
            f"{d.service} {d.version} {round(d.minutes_ago / 60)} h ago: {d.note}{more}",
            signal=True,
            data={
                "deploys": [
                    {"ref": x.id, "service": x.service, "version": x.version, "note": x.note}
                    for x in deploys
                ]
            },
        )

    def _runbooks(self, args: dict[str, Any]) -> ToolResult:
        words = [w for w in args["query"].lower().split() if len(w) > 1]

        def score(text: str, tags: list[str]) -> int:
            hay = [t.lower() for t in tags] + text.lower().split()
            return sum(1 for w in words if any(w == h or w in h.split() for h in hay))

        hits = sorted(
            ((score(r.title, r.tags), r) for r in l1_seed().runbooks),
            key=lambda p: -p[0],
        )
        hits = [(s, r) for s, r in hits if s > 0][:2]
        if not hits:
            return ToolResult("runbooks.search", args, "runbooks:none", "no matching runbook")
        top = hits[0][1]
        return ToolResult(
            "runbooks.search",
            args,
            top.id,
            f"{top.id} {top.title}: {top.snippet}",
            signal=True,
            data={"hits": [{"ref": r.id, "title": r.title, "snippet": r.snippet} for _, r in hits]},
        )
