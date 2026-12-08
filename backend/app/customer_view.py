"""What a customer's browser may hold: their own chat, their own orders and their own case.

The staff stream carries everything: every customer, phone number, order and case. The customer
chat follows this projection instead. It keeps the shape of the demo snapshot so the chat screens
read it the same way, but every other record is left out, and no internal ID is left in:
orders go by an opaque handle (`order-1`, ...), the case by `CASE_HANDLE`. Phone numbers in the
chat and in the case's statement are masked, since the demo has one shared chat and the next
visitor would see them.
"""

import re

from app.domain.content import content
from app.domain.types import (
    CamelModel,
    CaseStage,
    Channel,
    ChatMessage,
    ChatSession,
    Counters,
    CustomerNotification,
    DemoData,
    Order,
    ScenarioId,
    Statement,
)
from app.privacy import mask_phone

CASE_HANDLE = "your-case"
ORDER_HANDLE_PREFIX = "order-"
# A phone number as a customer types it: nine or more digits, maybe with +, spaces or dashes.
_PHONE = re.compile(r"\+?[0-9](?:[\s()-]?[0-9]){8,}")


class CustomerCase(CamelModel):
    """A case as its customer's tracker needs it: where it stands, never the verdict behind it."""

    id: str
    scenario_id: ScenarioId
    customer_id: str
    order_id: str
    channel: Channel
    statement: Statement
    opened_at: int
    investigation_started_at: int
    stage: CaseStage
    fixed_at: int | None = None


class CustomerView(CamelModel):
    """The demo snapshot, cut down to the chat customer's own records."""

    version: int
    demo_started_at: int
    customers: dict[str, object]
    orders: dict[str, Order]
    cases: dict[str, CustomerCase]
    incidents: dict[str, object]
    aggregator_cases: dict[str, object]
    mcp_log: list[object]
    notifications: list[CustomerNotification]
    chat: ChatSession
    agent_auto: bool
    counters: Counters


def order_handles(d: DemoData) -> dict[str, str]:
    """The chat customer's order IDs, each with the handle the customer's browser knows it by."""
    customer_id = content().chat_customer.id
    own = (o.id for o in d.orders.values() if o.customer_id == customer_id)
    return {order_id: f"{ORDER_HANDLE_PREFIX}{i}" for i, order_id in enumerate(own, start=1)}


def order_for_handle(d: DemoData, handle: str) -> str | None:
    """The order ID behind one of the chat customer's handles, or None if it is not one."""
    return next((oid for oid, h in order_handles(d).items() if h == handle), None)


def _mask(number: str) -> str:
    digits = re.sub(r"[^0-9]", "", number)
    national = digits[3:] if digits.startswith("966") else digits.removeprefix("0")
    return mask_phone(f"+966{national}")


def mask_phones(text: str) -> str:
    """Every phone number in `text` masked, as staff see them: "+966 5• ••• ••31"."""
    return _PHONE.sub(lambda m: _mask(m.group(0)), text)


def _message(m: ChatMessage, handles: dict[str, str]) -> ChatMessage:
    update: dict[str, object] = {}
    if m.text is not None:
        update["text"] = mask_phones(m.text)
    if m.vars:
        update["vars"] = {
            k: handles.get(v, "") if k == "orderId" else mask_phones(v) for k, v in m.vars.items()
        }
    return m.model_copy(update=update)


def customer_view(d: DemoData) -> CustomerView:
    handles = order_handles(d)
    orders = {
        handles[o.id]: o.model_copy(update={"id": handles[o.id]})
        for o in d.orders.values()
        if o.id in handles
    }
    case = d.cases.get(d.chat.case_id) if d.chat.case_id else None
    cases: dict[str, CustomerCase] = {}
    notifications: list[CustomerNotification] = []
    if case is not None:
        cases[CASE_HANDLE] = CustomerCase.model_validate(
            {
                **case.model_dump(include=set(CustomerCase.model_fields)),
                "id": CASE_HANDLE,
                "orderId": handles.get(case.order_id, ""),
                "statement": case.statement.model_copy(
                    update={"text": mask_phones(case.statement.text)}
                ),
            }
        )
        notifications = [
            n.model_copy(update={"case_id": CASE_HANDLE})
            for n in d.notifications
            if n.case_id == case.id
        ]
    chat = d.chat.model_copy(
        update={
            "case_id": CASE_HANDLE if case is not None else None,
            "messages": [_message(m, handles) for m in d.chat.messages],
        }
    )
    return CustomerView(
        version=d.version,
        demo_started_at=d.demo_started_at,
        customers={},
        orders=orders,
        cases=cases,
        incidents={},
        aggregator_cases={},
        mcp_log=[],
        notifications=notifications,
        chat=chat,
        agent_auto=d.agent_auto,
        counters=Counters(case=0, incident=0, aggregator_case=0, customer=0, seq=0),
    )
