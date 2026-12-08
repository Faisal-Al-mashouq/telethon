"""The demo's business rules as pure functions: (data, args, now) -> new data.

A faithful port of frontend/src/data/engine.ts, plus `stage_at` and `case_group` from
selectors.ts and `customer_ack` and `customer_fixed` from customerMessages.ts. The golden story
(tests/golden/story.json) checks that both engines reach the same states.

Every function copies `data` before changing it, and returns `data` itself when nothing changes.
"""

import math
from collections.abc import Sequence
from typing import Literal

from app.domain.content import content, investigation_ms, make_customer, make_order
from app.domain.types import (
    Aggregator,
    AggregatorCase,
    AutoJoinStop,
    Case,
    CaseStage,
    Channel,
    ChatMessage,
    ChatMessageInput,
    ChatSession,
    ChatStep,
    Counters,
    Customer,
    CustomerNotification,
    DemoData,
    HumanAction,
    Incident,
    Locale,
    Localized,
    McpActivity,
    McpTool,
    OwnerKind,
    ScenarioId,
    Statement,
    ThreadMessage,
    TimelineEvent,
)

SEC = 1000
MIN = 60 * SEC

# How sure L0 was that it found the right order for the first report. The real L0 reports its own.
L0_ORDER_MATCH = 0.93

# The confidence a mocked aggregator agent reports over MCP with each judgment.
AGENT_CONFIDENCE_CONFIRM = 0.96
AGENT_CONFIDENCE_FIX = 0.94

# Which scenario a chat order leads to when the customer reports a fault with it.
# Which fault a chat order points to: the eSIM is Nova's eSIM fault, the top-up that never arrived
# is Soob's payment fault, the add-on that never applied is the bundle fault.
CHAT_ORDER_SCENARIO: dict[str, ScenarioId] = {"ORD-77812": 5, "ORD-77544": 1, "ORD-76102": 3}

Actor = Literal["human", "ai", "system", "agent"]


def _clone(data: DemoData) -> DemoData:
    return data.model_copy(deep=True)


def _js_round(x: float) -> int:
    """JavaScript's Math.round: halves round up, where Python's round() rounds them to even."""
    return math.floor(x + 0.5)


def _next_seq(d: DemoData) -> str:
    d.counters.seq += 1
    return f"{d.counters.seq}"


def _scenario_order_id(scenario_id: ScenarioId, n: int) -> str:
    return f"ORD-{70000 + n * 7 + scenario_id}"


def _aggregator_of(c: Case) -> Aggregator | None:
    aggregator_id = c.verdict.aggregator_id
    return content().aggregators.get(aggregator_id) if aggregator_id else None


def _same_text(text: str) -> Localized:
    return Localized(en=text, ar=text)


# ---------------------------------------------------------------- selectors


def stage_at(c: Case, now: int) -> CaseStage:
    """A case's stage at `now`: `investigating` becomes `review` once L1's steps finish."""
    if c.stage != "investigating":
        return c.stage
    done_at = c.investigation_started_at + investigation_ms(c.scenario_id)
    return "review" if now >= done_at else "investigating"


def case_group(d: DemoData, c: Case) -> list[Case]:
    """The case and every case grouped with it into an incident, first report first."""
    if not c.incident_id:
        return [c]
    incident = d.incidents.get(c.incident_id)
    if not incident:
        return [c]
    return [d.cases[i] for i in incident.case_ids if i in d.cases]


TrackerStatus = Literal["received", "diagnosing", "with_provider", "fixed"]


def customer_status(c: Case, now: int) -> TrackerStatus:
    """Where the customer's case stands, in the four plain steps their tracker shows."""
    stage = stage_at(c, now)
    if stage == "fixed":
        return "fixed"
    if stage == "with_owner":
        return "with_provider"
    if stage == "investigating" and now - c.opened_at < 3 * SEC:
        return "received"
    return "diagnosing"


# ---------------------------------------------------------------- customer messages


def _routed_as_found(c: Case) -> bool:
    found = content().scenarios[c.scenario_id].verdict
    return c.verdict.owner == found.owner and (
        c.verdict.owner != "aggregator" or c.verdict.aggregator_id == found.aggregator_id
    )


def customer_ack(c: Case) -> Localized:
    """The update sent when a human approves: what went wrong and who is fixing it."""
    if _routed_as_found(c):
        return content().scenarios[c.scenario_id].customer_ack.model_copy()
    aggregator = _aggregator_of(c)
    if c.verdict.owner == "customer":
        return Localized(
            en=(
                "We checked our systems and our partner's, and both are working. The problem is "
                "a setting on your side. One of our team will message you shortly with the steps "
                "to fix it."
            ),
            ar=(
                "فحصنا أنظمتنا وأنظمة شريكنا وكلها تعمل، والمشكلة في إعداد من جهتك. "
                "سيراسلك أحد أعضاء فريقنا قريبًا بخطوات الإصلاح."
            ),
        )
    if c.verdict.owner == "aggregator" and aggregator:
        return Localized(
            en=(
                f"We found the problem: it's on {aggregator.name.en}'s side. We've sent them the "
                "details and we're tracking their fix. We'll message you as soon as it's done."
            ),
            ar=(
                f"وجدنا المشكلة: الخلل من جهة {aggregator.name.ar}. "
                "أرسلنا لهم التفاصيل ونتابع الإصلاح، وسنراسلك فور الانتهاء."
            ),
        )
    return Localized(
        en=(
            "We found the problem: it's on our side. Our team is fixing it now, and we'll "
            "message you as soon as it's done."
        ),
        ar="وجدنا المشكلة: الخلل من جهتنا. فريقنا يصلحه الآن، وسنراسلك فور الانتهاء.",
    )


def customer_fixed(c: Case) -> Localized:
    """The update sent when the fix lands. After a reroute it names no one."""
    if _routed_as_found(c):
        return content().scenarios[c.scenario_id].customer_update.model_copy()
    return Localized(
        en=(
            "Good news: the problem is fixed, and everything should work now. If it doesn't, "
            "reply here and we'll pick it up."
        ),
        ar=(
            "أخبار سارّة: تم إصلاح المشكلة، ويُفترض أن كل شيء يعمل الآن. "
            "إن استمر الخلل فراسلنا هنا وسنتابع."
        ),
    )


# ---------------------------------------------------------------- initial data


def initial_chat() -> ChatSession:
    return ChatSession(
        step="describe",
        messages=[ChatMessage(id="m0", at=0, from_="l0", text_key="l0.greeting")],
    )


def create_initial_data(now: int) -> DemoData:
    c = content()
    d = DemoData(
        version=1,
        demo_started_at=now,
        customers={},
        orders={},
        cases={},
        incidents={},
        aggregator_cases={},
        mcp_log=[],
        notifications=[],
        chat=initial_chat(),
        agent_auto=True,
        counters=Counters(case=24830, incident=412, aggregator_case=1037, customer=0, seq=0),
    )

    for customer in [*c.baseline_customers, c.chat_customer]:
        d.customers[customer.id] = customer.model_copy(deep=True)
    for order in c.chat_orders:
        d.orders[order.id] = order.model_copy(deep=True)

    for i, s in enumerate(c.seed_cases):
        customer = d.customers[s.customer_id]
        scenario = c.scenarios[s.scenario_id]
        opened_at = now - s.opened_minutes_ago * MIN
        order_id = _scenario_order_id(s.scenario_id, 100 + i)
        d.orders[order_id] = make_order(order_id, customer.id, s.scenario_id)

        case = Case(
            id=s.id,
            scenario_id=s.scenario_id,
            customer_id=customer.id,
            order_id=order_id,
            channel=s.channel,
            statement=Statement(
                text=(s.statement or scenario.customer_statement).get(customer.language),
                locale=customer.language,
            ),
            opened_at=opened_at,
            sla_due_at=opened_at + c.constants.review_sla_minutes * MIN,
            investigation_started_at=opened_at + 20 * SEC,
            stage=s.stage,
            verdict=scenario.verdict.model_copy(deep=True),
            incident_id=s.incident_id,
            assignee=c.constants.current_reviewer,
            aggregator_case_id=s.aggregator_case_id,
            actions=[],
        )
        if s.approved_minutes_ago is not None and s.approved_by:
            case.actions.append(
                HumanAction(
                    kind="approved", by=s.approved_by, at=now - s.approved_minutes_ago * MIN
                )
            )
        d.cases[case.id] = case

        if s.incident_id:
            incident = d.incidents.get(s.incident_id) or Incident(
                id=s.incident_id,
                scenario_id=s.scenario_id,
                case_ids=[],
                created_at=opened_at,
                timeline=[
                    TimelineEvent(
                        kind="first_report",
                        at=opened_at,
                        by="l0",
                        actor="ai",
                        confidence=L0_ORDER_MATCH,
                    )
                ],
            )
            incident.case_ids.append(case.id)
            d.incidents[s.incident_id] = incident

    for incident in d.incidents.values():
        last = d.cases[incident.case_ids[-1]]
        incident.timeline.append(
            TimelineEvent(
                kind="grouped",
                at=last.investigation_started_at + investigation_ms(incident.scenario_id),
                by="l1",
                actor="ai",
                count=len(incident.case_ids),
            )
        )

    for s in c.seed_aggregator_cases:
        sent_at = now - s.sent_minutes_ago * MIN
        aggregator = c.aggregators[s.aggregator_id]
        source = d.cases[s.source_case_id]
        approved_by = next(
            (a.by for a in source.actions if a.kind == "approved"), c.constants.current_reviewer
        )
        ac = AggregatorCase(
            id=s.id,
            aggregator_id=s.aggregator_id,
            scenario_id=s.scenario_id,
            source_case_id=s.source_case_id,
            customer_count=1,
            status=s.status,
            sent_at=sent_at,
            sla_due_at=sent_at + aggregator.sla_hours * 60 * MIN,
            reminders_sent=0,
            thread=[_sent_message(d, approved_by, sent_at)],
        )
        for after in s.reminders_at_minutes_after_send or []:
            ac.reminders_sent += 1
            ac.thread.append(_reminder_message(d, ac, sent_at + after * MIN))
        if s.status == "fixed" and s.fixed_after_minutes is not None:
            fixed_at = sent_at + s.fixed_after_minutes * MIN
            fixed_by = s.fixed_by or f"{s.aggregator_id}-ops"
            by_agent = bool(s.fixed_by and s.fixed_by.endswith("agent"))
            ac.stopped_at = fixed_at
            ac.thread.append(
                ThreadMessage(
                    id=_next_seq(d),
                    at=fixed_at,
                    from_="agent" if by_agent else "aggregator",
                    author=fixed_by,
                    kind="fix",
                    confidence=AGENT_CONFIDENCE_FIX if by_agent else None,
                    body=c.scenarios[s.scenario_id].fix_note.model_copy(),
                )
            )
            source.fixed_at = fixed_at
            source.actions.append(HumanAction(kind="fix_posted", by=fixed_by, at=fixed_at))
        d.aggregator_cases[ac.id] = ac

    _seed_notifications(d)
    return d


def _seed_notifications(d: DemoData) -> None:
    """The updates the seeded cases' customers already got: one on approval and one on fix, as
    `_notify` sends them live. Oldest first. Their ids are fixed, so the id counter (and every id
    the live demo hands out) stays where it was."""
    sent: list[CustomerNotification] = []
    for c in d.cases.values():
        customer = d.customers[c.customer_id]
        approved = next((a.at for a in c.actions if a.kind == "approved"), None)
        due: list[tuple[Literal["ack", "fixed"], int | None]] = [
            ("ack", approved),
            ("fixed", c.fixed_at),
        ]
        for kind, at in due:
            if at is None:
                continue
            text = customer_ack(c) if kind == "ack" else customer_fixed(c)
            sent.append(
                CustomerNotification(
                    id=f"n-{c.id}-{kind}",
                    case_id=c.id,
                    customer_id=customer.id,
                    locale=customer.language,
                    kind=kind,
                    body=text.get(customer.language),
                    at=at,
                )
            )
    d.notifications = sorted(sent, key=lambda n: n.at)


# ---------------------------------------------------------------- new cases


def _add_case(
    d: DemoData,
    *,
    scenario_id: ScenarioId,
    customer: Customer,
    order_id: str,
    channel: Channel,
    statement: Statement,
    investigation_started_at: int,
    now: int,
) -> str:
    c = content()
    d.counters.case += 1
    case_id = f"CR-{d.counters.case}"
    d.customers[customer.id] = customer
    case = Case(
        id=case_id,
        scenario_id=scenario_id,
        customer_id=customer.id,
        order_id=order_id,
        channel=channel,
        statement=statement,
        opened_at=now,
        sla_due_at=now + c.constants.review_sla_minutes * MIN,
        investigation_started_at=investigation_started_at,
        stage="investigating",
        verdict=c.scenarios[scenario_id].verdict.model_copy(deep=True),
        assignee=c.constants.current_reviewer,
        actions=[],
    )
    d.cases[case_id] = case
    # L1 can only match a root cause once it has a verdict; still-running cases are grouped by tick.
    if stage_at(case, now) == "review":
        _group(d, case, now)
    return case_id


def _same_fault(d: DemoData, a: Case, b: Case) -> bool:
    """The same fault: the same failure state, at the same aggregator, on the same product.
    Anything less and the report stands alone, however alike the two customers sound."""
    x, y = d.orders.get(a.order_id), d.orders.get(b.order_id)
    return (
        a.scenario_id == b.scenario_id
        and (x.aggregator_id if x else None) == (y.aggregator_id if y else None)
        and (x.product.en if x else None) == (y.product.en if y else None)
    )


def _group(d: DemoData, c: Case, now: int) -> None:
    """L1 groups a new case with open cases that share its root cause."""
    # A fault on a customer's own phone is theirs alone, however many share the pattern.
    if c.verdict.owner == "customer":
        return
    open_incident = next(
        (
            i
            for i in d.incidents.values()
            if _same_fault(d, d.cases[i.case_ids[0]], c)
            and any(d.cases[cid].stage not in ("fixed", "rejected") for cid in i.case_ids)
        ),
        None,
    )
    if open_incident:
        _join_incident(d, open_incident, c, now)
        return
    peers = [
        x
        for x in d.cases.values()
        if x.id != c.id
        and _same_fault(d, x, c)
        and not x.incident_id
        # A peer L1 is still investigating has no verdict yet; it joins when it finishes.
        and stage_at(x, now) == "review"
    ]
    if not peers:
        return

    d.counters.incident += 1
    members = sorted([*peers, c], key=lambda m: m.opened_at)
    incident = Incident(
        id=f"INC-{d.counters.incident:04d}",
        scenario_id=c.scenario_id,
        case_ids=[m.id for m in members],
        created_at=now,
        timeline=[
            TimelineEvent(
                kind="first_report",
                at=members[0].opened_at,
                by="l0",
                actor="ai",
                confidence=L0_ORDER_MATCH,
            ),
            TimelineEvent(kind="grouped", at=now, by="l1", actor="ai", count=len(members)),
        ],
    )
    lead = members[0]
    for m in members:
        m.incident_id = incident.id
        m.verdict = lead.verdict.model_copy(deep=True)
        m.verdict_edited_by = lead.verdict_edited_by
    d.incidents[incident.id] = incident


def _join_incident(d: DemoData, incident: Incident, c: Case, now: int) -> None:
    lead = d.cases[incident.case_ids[0]]
    c.incident_id = incident.id
    c.verdict = lead.verdict.model_copy(deep=True)
    c.verdict_edited_by = lead.verdict_edited_by
    # Keep the first customer to report at the front, even if L1 finished them last.
    incident.case_ids.append(c.id)
    incident.case_ids.sort(key=lambda cid: d.cases[cid].opened_at)
    first = next((e for e in incident.timeline if e.kind == "first_report"), None)
    if first:
        first.at = d.cases[incident.case_ids[0]].opened_at
    grouped = next((e for e in incident.timeline if e.kind == "grouped"), None)
    if grouped:
        grouped.count = len(incident.case_ids)
        grouped.at = now
    # Joining an incident that a human already approved: that approval covers this case, and the
    # case records whose approval it was. The incident's timeline holds the approval, because the
    # lead can be a late first reporter that was itself only covered. No approval, nothing is sent.
    approval = next((e for e in reversed(incident.timeline) if e.kind == "approved"), None)
    # A reviewer can end that standing approval; from then on a late case waits for review.
    if approval and lead.stage == "with_owner" and not incident.auto_join_stopped:
        c.stage = "with_owner"
        c.actions.append(HumanAction(kind="covered", by=approval.by, at=now, note=incident.id))
        c.aggregator_case_id = lead.aggregator_case_id
        _notify(d, c, "ack", now)
        if lead.aggregator_case_id:
            d.aggregator_cases[lead.aggregator_case_id].customer_count += 1


def _new_customer(d: DemoData) -> Customer:
    customer = make_customer(d.counters.customer)
    d.counters.customer += 1
    return customer


def _statement_for(scenario_id: ScenarioId, customer: Customer) -> Statement:
    text = content().scenarios[scenario_id].customer_statement.get(customer.language)
    return Statement(text=text, locale=customer.language)


def trigger_scenario(data: DemoData, scenario_id: ScenarioId, now: int) -> DemoData:
    d = _clone(data)
    customer = _new_customer(d)
    order_id = _scenario_order_id(scenario_id, 200 + d.counters.customer)
    d.orders[order_id] = make_order(order_id, customer.id, scenario_id)
    _add_case(
        d,
        scenario_id=scenario_id,
        customer=customer,
        order_id=order_id,
        channel="voice" if d.counters.customer % 2 else "chat",
        statement=_statement_for(scenario_id, customer),
        investigation_started_at=now,
        now=now,
    )
    return d


def spawn_customers(data: DemoData, count: int, scenario_id: ScenarioId, now: int) -> DemoData:
    d = _clone(data)
    for i in range(count):
        customer = _new_customer(d)
        order_id = _scenario_order_id(scenario_id, 200 + d.counters.customer)
        d.orders[order_id] = make_order(order_id, customer.id, scenario_id)
        # Spawned cases match an existing pattern, so L1 has already finished them.
        _add_case(
            d,
            scenario_id=scenario_id,
            customer=customer,
            order_id=order_id,
            channel="voice" if i % 3 == 0 else "chat",
            statement=_statement_for(scenario_id, customer),
            investigation_started_at=now - investigation_ms(scenario_id),
            now=now,
        )
    return d


def escalate_from_chat(
    data: DemoData, *, order_id: str, text: str, locale: Locale, channel: Channel, now: int
) -> DemoData:
    # engine.ts returns an equal copy here; returning `data` keeps the revision (PLAN.md §6).
    if data.chat.case_id:
        return data
    d = _clone(data)
    scenario_id = CHAT_ORDER_SCENARIO.get(order_id, 5)
    chat_customer_id = content().chat_customer.id
    customer = d.customers[chat_customer_id].model_copy(update={"language": locale})
    case_id = _add_case(
        d,
        scenario_id=scenario_id,
        customer=customer,
        order_id=order_id,
        channel=channel,
        statement=Statement(text=text, locale=locale),
        investigation_started_at=now,
        now=now,
    )
    d.chat.case_id = case_id
    d.chat.step = "escalated"
    return d


# ---------------------------------------------------------------- chat


def chat_append(data: DemoData, messages: Sequence[ChatMessageInput], now: int) -> DemoData:
    d = _clone(data)
    for m in messages:
        fields = m.model_dump(exclude_none=True)
        d.chat.messages.append(
            ChatMessage.model_validate({**fields, "id": f"m{_next_seq(d)}", "at": now})
        )
    return d


def chat_set_step(data: DemoData, step: ChatStep) -> DemoData:
    if data.chat.step == step:
        return data
    d = _clone(data)
    d.chat.step = step
    return d


def chat_reset(data: DemoData) -> DemoData:
    fresh = initial_chat()
    if data.chat == fresh:
        return data
    d = _clone(data)
    d.chat = fresh
    return d


# ---------------------------------------------------------------- L2 actions


def _reviewable(d: DemoData, case_id: str, now: int) -> list[Case]:
    c = d.cases.get(case_id)
    if not c:
        return []
    return [x for x in case_group(d, c) if stage_at(x, now) == "review"]


def _notify(d: DemoData, c: Case, kind: Literal["ack", "fixed"], now: int) -> None:
    customer = d.customers[c.customer_id]
    text = customer_ack(c) if kind == "ack" else customer_fixed(c)
    d.notifications.append(
        CustomerNotification(
            id=f"n{_next_seq(d)}",
            case_id=c.id,
            customer_id=customer.id,
            locale=customer.language,
            kind=kind,
            body=text.get(customer.language),
            at=now,
        )
    )


def _sent_message(d: DemoData, by: str, at: int) -> ThreadMessage:
    person = content().people.get(by)
    name = person.name if person else _same_text(by)
    return ThreadMessage(
        id=_next_seq(d),
        at=at,
        from_="soob",
        author=by,
        kind="sent",
        body=Localized(
            en=f"Approved by {name.en} at Soob and sent with the evidence pack.",
            ar=f"اعتمد الحالة في صوب: {name.ar}، وأُرسلت مع حزمة الأدلة.",
        ),
    )


def _reminder_message(d: DemoData, ac: AggregatorCase, at: int) -> ThreadMessage:
    pct = _js_round((at - ac.sent_at) / (ac.sla_due_at - ac.sent_at) * 100)
    return ThreadMessage(
        id=_next_seq(d),
        at=at,
        from_="system",
        author="caserelay",
        kind="reminder",
        body=Localized(
            en=f"Automatic reminder: {pct}% of the response time has passed.",
            ar=f"تذكير تلقائي: مضى {pct}% من وقت الاستجابة.",
        ),
    )


# How many MCP log entries `record_mcp_call` keeps. The console shows the most recent few.
MCP_LOG_LIMIT = 200


def _log_mcp(
    d: DemoData,
    tool: McpTool,
    direction: Literal["in", "out"],
    ac: AggregatorCase,
    summary: Localized,
    at: int,
) -> None:
    d.mcp_log.append(
        McpActivity(
            id=f"mcp{_next_seq(d)}",
            at=at,
            direction=direction,
            tool=tool,
            aggregator_case_id=ac.id,
            summary=summary,
        )
    )


def record_mcp_call(
    data: DemoData,
    tool: McpTool,
    aggregator_case_id: str | None,
    summary: Localized,
    now: int,
) -> DemoData:
    """Logs a call an aggregator's own agent made on CaseRelay's MCP tools, keeping the newest
    MCP_LOG_LIMIT entries.

    Only the HTTP API calls this, so it is the one place the log can grow without a person
    acting. engine.ts has no cap, and `_log_mcp` doesn't cap either, so the story stays exact:
    the engine's own entries are bounded by MAX_CASES (PLAN.md §10)."""
    d = _clone(data)
    d.mcp_log.append(
        McpActivity(
            id=f"mcp{_next_seq(d)}",
            at=now,
            direction="in",
            tool=tool,
            aggregator_case_id=aggregator_case_id,
            summary=summary.model_copy(),
        )
    )
    d.mcp_log = d.mcp_log[-MCP_LOG_LIMIT:]
    return d


def approve(data: DemoData, case_id: str, by: str, now: int) -> DemoData:
    group = _reviewable(data, case_id, now)
    if not group:
        return data
    lead = group[0]
    if lead.verdict.owner == "unknown":
        return data
    aggregator = _aggregator_of(lead)
    if lead.verdict.owner == "aggregator" and not aggregator:
        return data

    d = _clone(data)
    cases = [d.cases[c.id] for c in group]
    incident = d.incidents[lead.incident_id] if lead.incident_id else None

    for c in cases:
        c.stage = "with_owner"
        c.actions.append(HumanAction(kind="approved", by=by, at=now))
        _notify(d, c, "ack", now)
    if incident:
        incident.timeline.append(TimelineEvent(kind="approved", at=now, by=by, actor="human"))

    # Reports held back after the standing approval ended join the case the owner already has.
    sent = (
        d.aggregator_cases.get(incident.aggregator_case_id)
        if incident and incident.aggregator_case_id
        else None
    )
    if (
        sent
        and not aggregator_case_closed(sent)
        and sent.aggregator_id == lead.verdict.aggregator_id
    ):
        sent.customer_count += len(cases)
        for c in cases:
            c.aggregator_case_id = sent.id
        return d

    if lead.verdict.owner == "aggregator" and aggregator:
        d.counters.aggregator_case += 1
        ac = AggregatorCase(
            id=f"AC-{d.counters.aggregator_case}",
            aggregator_id=aggregator.id,
            scenario_id=lead.scenario_id,
            source_case_id=lead.id,
            incident_id=incident.id if incident else None,
            customer_count=len(cases),
            status="new",
            sent_at=now,
            sla_due_at=now + aggregator.sla_hours * 60 * MIN,
            reminders_sent=0,
            thread=[_sent_message(d, by, now)],
        )
        d.aggregator_cases[ac.id] = ac
        for c in cases:
            c.aggregator_case_id = ac.id
        if incident:
            incident.aggregator_case_id = ac.id
            incident.timeline.append(
                TimelineEvent(kind="sent", at=now, by=aggregator.id, actor="system")
            )
        if aggregator.agent_connected:
            _log_mcp(
                d,
                "notify_new_case",
                "out",
                ac,
                Localized(
                    en=f"New case {ac.id} available to the agent",
                    ar=f"الحالة {ac.id} متاحة للوكيل",
                ),
                now,
            )
    elif incident:
        # Soob's own team, or the customer, whose ack already carries the steps.
        incident.timeline.append(TimelineEvent(kind="sent", at=now, by="platform", actor="system"))
    return d


def edit_verdict(
    data: DemoData,
    case_id: str,
    *,
    owner: OwnerKind | None = None,
    aggregator_id: str | None = None,
    description: str | None = None,
    by: str,
    now: int,
) -> DemoData:
    group = _reviewable(data, case_id, now)
    if not group:
        return data
    d = _clone(data)
    for x in group:
        c = d.cases[x.id]
        if owner:
            c.verdict.owner = owner
        if owner and owner != "aggregator":
            c.verdict.aggregator_id = None
        if aggregator_id:
            c.verdict.aggregator_id = aggregator_id
        if description is not None:
            c.verdict.description = _same_text(description)
        c.verdict_edited_by = by
        c.actions.append(HumanAction(kind="edited", by=by, at=now))
    return d


def reject(data: DemoData, case_id: str, reason: str, by: str, now: int) -> DemoData:
    group = _reviewable(data, case_id, now)
    if not group:
        return data
    d = _clone(data)
    for x in group:
        c = d.cases[x.id]
        c.stage = "rejected"
        c.actions.append(HumanAction(kind="rejected", by=by, at=now, note=reason))
    return d


def reassign(data: DemoData, case_id: str, assignee: str, by: str, now: int) -> DemoData:
    if case_id not in data.cases:
        return data
    d = _clone(data)
    for c in case_group(d, d.cases[case_id]):
        c.assignee = assignee
        c.actions.append(HumanAction(kind="reassigned", by=by, at=now, note=assignee))
    return d


def reveal(data: DemoData, case_id: str, by: str, now: int) -> DemoData:
    if case_id not in data.cases:
        return data
    d = _clone(data)
    d.cases[case_id].actions.append(HumanAction(kind="revealed", by=by, at=now))
    return d


# ---------------------------------------------------------------- fixes


def _close_cases(
    d: DemoData,
    case_ids: Sequence[str],
    by: str,
    actor: Actor,
    now: int,
    confidence: float | None = None,
) -> None:
    closed: list[Case] = []
    for case_id in case_ids:
        c = d.cases[case_id]
        if c.stage != "with_owner":
            continue
        c.stage = "fixed"
        c.fixed_at = now
        c.actions.append(HumanAction(kind="fix_posted", by=by, at=now))
        _notify(d, c, "fixed", now)
        closed.append(c)
    incident_id = closed[0].incident_id if closed else None
    incident = d.incidents.get(incident_id) if incident_id else None
    if incident:
        incident.timeline.append(
            TimelineEvent(kind="fixed", at=now, by=by, actor=actor, confidence=confidence)
        )
        incident.timeline.append(
            TimelineEvent(
                kind="notified", at=now, by="caserelay", actor="system", count=len(closed)
            )
        )


def post_fix(
    data: DemoData,
    aggregator_case_id: str,
    *,
    by: str,
    note: str | Localized,
    now: int,
    confidence: float | None = None,
) -> DemoData:
    current = data.aggregator_cases.get(aggregator_case_id)
    if not current or aggregator_case_closed(current):
        return data
    d = _clone(data)
    ac = d.aggregator_cases[aggregator_case_id]
    person = content().people.get(by)
    is_agent = person is not None and person.kind == "agent"
    ac.status = "fixed"
    ac.stopped_at = now
    ac.thread.append(
        ThreadMessage(
            id=_next_seq(d),
            at=now,
            from_="agent" if is_agent else "aggregator",
            author=by,
            kind="fix",
            confidence=confidence if is_agent else None,
            body=_same_text(note) if isinstance(note, str) else note.model_copy(),
        )
    )
    if is_agent:
        _log_mcp(
            d,
            "post_fix",
            "in",
            ac,
            Localized(en=f"Fix posted on {ac.id}", ar=f"نُشر الإصلاح على {ac.id}"),
            now,
        )
    ids = d.incidents[ac.incident_id].case_ids if ac.incident_id else [ac.source_case_id]
    _close_cases(
        d, list(ids), by, "agent" if is_agent else "human", now, confidence if is_agent else None
    )
    return d


def stop_auto_join(data: DemoData, incident_id: str, by: str, now: int) -> DemoData:
    """Ends an incident's standing approval. Reports already covered stay with the owner; later
    ones join the incident and wait for a reviewer."""
    incident = data.incidents.get(incident_id)
    if not incident or incident.auto_join_stopped:
        return data
    if not any(e.kind == "approved" for e in incident.timeline):
        return data
    d = _clone(data)
    d.incidents[incident_id].auto_join_stopped = AutoJoinStop(by=by, at=now)
    return d


def aggregator_case_closed(ac: AggregatorCase) -> bool:
    """Nothing more happens on it: the aggregator fixed it, or returned it to Soob."""
    return ac.status in ("fixed", "returned")


def return_case(
    data: DemoData, aggregator_case_id: str, *, by: str, reason: str, now: int
) -> DemoData:
    """The aggregator says the fault isn't theirs and gives a reason. Every case on it goes back
    to Soob's reviewer, who can send it again or change the owner. The aggregator's clock stops,
    and the customers hear nothing new: they were told the cause was found, and that may still be
    true."""
    current = data.aggregator_cases.get(aggregator_case_id)
    reason = reason.strip()
    if not current or not reason or aggregator_case_closed(current):
        return data
    d = _clone(data)
    ac = d.aggregator_cases[aggregator_case_id]
    ac.status = "returned"
    ac.stopped_at = now
    ac.thread.append(
        ThreadMessage(
            id=_next_seq(d),
            at=now,
            from_="aggregator",
            author=by,
            kind="returned",
            body=_same_text(reason),
        )
    )
    incident = d.incidents[ac.incident_id] if ac.incident_id else None
    for case_id in list(incident.case_ids) if incident else [ac.source_case_id]:
        c = d.cases[case_id]
        if c.aggregator_case_id != ac.id or c.stage != "with_owner":
            continue
        c.stage = "review"
        c.aggregator_case_id = None
        c.sla_due_at = now + content().constants.review_sla_minutes * MIN
        c.actions.append(HumanAction(kind="returned", by=by, at=now, note=reason))
    if incident:
        incident.aggregator_case_id = None
        incident.timeline.append(TimelineEvent(kind="returned", at=now, by=by, actor="human"))
    return d


def mark_fixed(data: DemoData, case_id: str, by: str, now: int) -> DemoData:
    """Closes a case Soob's side can vouch for: a Soob engineer after their fix ships, or the
    reviewer once a customer confirms their own fix worked."""
    c = data.cases.get(case_id)
    if not c or c.stage != "with_owner":
        return data
    if c.verdict.owner not in ("soob", "customer"):
        return data
    d = _clone(data)
    _close_cases(d, [x.id for x in case_group(d, d.cases[case_id])], by, "human", now)
    return d


_STATUS_ORDER = ("new", "acknowledged", "fixing", "fixed")


def update_status(
    data: DemoData,
    aggregator_case_id: str,
    status: Literal["acknowledged", "fixing"],
    *,
    by: str,
    now: int,
    confidence: float | None = None,
) -> DemoData:
    """The owner moves its case forward: acknowledged once it has the case, fixing once it has
    confirmed the fault. A case never moves back, and a fixed case stays fixed."""
    current = data.aggregator_cases.get(aggregator_case_id)
    if not current or aggregator_case_closed(current):
        return data
    if _STATUS_ORDER.index(status) <= _STATUS_ORDER.index(current.status):
        return data
    d = _clone(data)
    ac = d.aggregator_cases[aggregator_case_id]
    person = content().people.get(by)
    is_agent = person is not None and person.kind == "agent"
    was_new = ac.status == "new"
    ac.status = status
    if status == "acknowledged":
        message = ThreadMessage(
            id=_next_seq(d),
            at=now,
            from_="agent" if is_agent else "aggregator",
            author=by,
            kind="acknowledged",
            confidence=confidence,
            body=Localized(
                en="Pulled the case and evidence pack. Checking it against our systems now.",
                ar="سحبتُ الحالة وحزمة الأدلة، وأتحقق منها في أنظمتنا الآن.",
            ),
        )
    else:
        message = ThreadMessage(
            id=_next_seq(d),
            at=now,
            from_="agent" if is_agent else "aggregator",
            author=by,
            kind="status",
            confidence=confidence,
            body=Localized(
                en=(
                    "Confirmed: the fault is on our side, as the evidence shows. "
                    "Working on the fix."
                ),
                ar="تأكدنا: الخلل من جهتنا كما تُظهر الأدلة. نعمل على الإصلاح.",
            ),
        )
    ac.thread.append(message)
    if was_new and ac.incident_id:
        d.incidents[ac.incident_id].timeline.append(
            TimelineEvent(
                kind="acknowledged", at=now, by=by, actor="agent" if is_agent else "human"
            )
        )
    return d


# ---------------------------------------------------------------- time passing


def _last_activity(ac: AggregatorCase) -> int:
    """When anyone last acted on the case. Reminders don't count."""
    return max([ac.sent_at, *(m.at for m in ac.thread if m.kind != "reminder")])


def _agent_id(ac: AggregatorCase) -> str:
    return f"{ac.aggregator_id}-agent"


def _agent_works(d: DemoData, ac: AggregatorCase) -> bool:
    aggregator = content().aggregators.get(ac.aggregator_id)
    return (
        d.agent_auto
        and not aggregator_case_closed(ac)
        and aggregator is not None
        and aggregator.agent_connected
        and _agent_id(ac) in content().people
    )


def _agent_due(d: DemoData, ac: AggregatorCase, now: int) -> bool:
    if ac.status == "fixed" or ac.status == "returned" or not _agent_works(d, ac):
        return False
    step_seconds = content().constants.agent_step_seconds[ac.status]
    return now >= _last_activity(ac) + step_seconds * SEC


def _reminders_due(ac: AggregatorCase, now: int) -> int:
    if aggregator_case_closed(ac):
        return 0
    # Same float division as engine.ts, so 50/75/90% land on exactly the same millisecond.
    elapsed = (now - ac.sent_at) / (ac.sla_due_at - ac.sent_at)
    return sum(1 for t in content().constants.reminder_thresholds if elapsed >= t)


def _agent_step(d: DemoData, ac: AggregatorCase, now: int) -> DemoData:
    """The aggregator's agent takes one step on a case: pull it, confirm the fault, post the fix."""
    by = _agent_id(ac)
    if ac.status == "new":
        _log_mcp(
            d,
            "list_open_cases",
            "in",
            ac,
            Localized(en="Listed open cases (1 new)", ar="عرض الحالات المفتوحة (1 جديدة)"),
            now,
        )
        _log_mcp(
            d,
            "get_case",
            "in",
            ac,
            Localized(en=f"Read case {ac.id}", ar=f"قراءة الحالة {ac.id}"),
            now,
        )
        _log_mcp(
            d,
            "get_evidence",
            "in",
            ac,
            Localized(en="Pulled the evidence pack", ar="سحب حزمة الأدلة"),
            now,
        )
        return update_status(d, ac.id, "acknowledged", by=by, now=now)
    if ac.status == "acknowledged":
        _log_mcp(
            d,
            "update_status",
            "in",
            ac,
            Localized(en="Status set to fixing", ar="تحديث الحالة إلى قيد الإصلاح"),
            now,
        )
        return update_status(
            d, ac.id, "fixing", by=by, now=now, confidence=AGENT_CONFIDENCE_CONFIRM
        )
    return post_fix(
        d,
        ac.id,
        by=by,
        note=content().scenarios[ac.scenario_id].fix_note,
        now=now,
        confidence=AGENT_CONFIDENCE_FIX,
    )


def tick(data: DemoData, now: int) -> DemoData:
    """Advance time. L1 finishes investigations and groups matching cases, reminders go out at
    50/75/90% of an aggregator's SLA, and connected MCP agents work their cases one step at a
    time. Returns `data` itself when nothing is due.
    """
    finished = [
        c.id
        for c in data.cases.values()
        if c.stage == "investigating" and stage_at(c, now) == "review"
    ]
    work = [
        ac.id
        for ac in data.aggregator_cases.values()
        if _reminders_due(ac, now) > ac.reminders_sent or _agent_due(data, ac, now)
    ]
    if not finished and not work:
        return data

    d = _clone(data)
    for case_id in finished:
        c = d.cases[case_id]
        c.stage = "review"
        if not c.incident_id:
            _group(d, c, now)

    for ac_id in work:
        ac = d.aggregator_cases[ac_id]
        due = _reminders_due(ac, now)
        if due > ac.reminders_sent:
            # One message even when several thresholds passed since the last tick.
            ac.reminders_sent = due
            ac.thread.append(_reminder_message(d, ac, now))
            aggregator = content().aggregators.get(ac.aggregator_id)
            if aggregator and aggregator.agent_connected:
                _log_mcp(
                    d,
                    "reminder",
                    "out",
                    ac,
                    Localized(en=f"Reminder sent for {ac.id}", ar=f"أُرسل تذكير للحالة {ac.id}"),
                    now,
                )
        if _agent_due(d, ac, now):
            d = _agent_step(d, ac, now)
    return d
