import json
import re

from app.customer_view import (
    CASE_HANDLE,
    customer_view,
    mask_phones,
    order_for_handle,
    order_handles,
)
from app.domain import engine
from app.domain.commands import CommandAdapter, run_command
from app.domain.types import DemoData

T0 = 1_760_000_000_000


def chat_escalated() -> DemoData:
    """The seed plus the hero chat walked to an escalated Scenario 5 case, with a fix posted."""
    d = engine.create_initial_data(T0)
    for raw in (
        {"type": "chatAppend", "messages": [{"from": "customer", "text": "My eSIM is broken"}]},
        {"type": "chatAppend", "messages": [{"from": "customer", "text": "+966 55 214 7731"}]},
        {
            "type": "chatAppend",
            "messages": [
                {
                    "from": "l0",
                    "textKey": "l0.codeSent",
                    "vars": {"phone": "+966552147731"},
                    "widget": "code",
                }
            ],
        },
        {
            "type": "chatAppend",
            "messages": [{"from": "customer", "text": "eSIM", "vars": {"orderId": "ORD-77812"}}],
        },
        {
            "type": "escalate",
            "orderId": "ORD-77812",
            "text": "My eSIM is broken",
            "locale": "en",
            "channel": "chat",
        },
    ):
        d = run_command(d, CommandAdapter.validate_python(raw), T0)
    return d


def text_of(d: DemoData) -> str:
    return customer_view(d).model_dump_json(by_alias=True)


def test_holds_no_other_customer_and_no_internal_id() -> None:
    d = chat_escalated()
    body = text_of(d)

    for other in (c for c in d.customers.values() if c.id != "c-chat"):
        assert other.phone not in body
        assert other.name.en not in body
    assert not re.search(r"ORD-|CR-\d|AC-\d|INC-\d", body), body
    assert "+966552147731" not in body
    assert "214 7731" not in body


def test_keeps_the_chat_customer_s_own_orders_and_case_under_handles() -> None:
    d = chat_escalated()
    view = json.loads(text_of(d))

    assert list(view["orders"]) == ["order-1", "order-2", "order-3"]
    assert view["orders"]["order-1"]["plainLabel"]["en"] == "5G unlimited eSIM"
    assert view["chat"]["caseId"] == CASE_HANDLE
    assert view["cases"][CASE_HANDLE]["orderId"] == "order-1"
    assert "verdict" not in view["cases"][CASE_HANDLE]
    assert view["chat"]["messages"][-1]["vars"] == {"orderId": "order-1"}
    assert {k: v for k, v in view.items() if not v and v is not False} == {
        "customers": {},
        "incidents": {},
        "aggregatorCases": {},
        "mcpLog": [],
        "notifications": [],
    }


def test_carries_only_the_chat_case_s_updates() -> None:
    d = chat_escalated()
    case_id = d.chat.case_id
    assert case_id
    d = engine.approve(engine.tick(d, T0 + 60_000), case_id, "layla", T0 + 60_000)

    view = customer_view(d)

    ours = [n for n in d.notifications if n.case_id == case_id]
    assert ours
    assert [n.body for n in view.notifications] == [n.body for n in ours]
    assert {n.case_id for n in view.notifications} == {CASE_HANDLE}
    assert view.cases[CASE_HANDLE].stage == "with_owner"


def test_maps_handles_back_to_the_customer_s_own_orders_only() -> None:
    d = chat_escalated()

    assert order_handles(d) == {
        "ORD-77812": "order-1",
        "ORD-77544": "order-2",
        "ORD-76102": "order-3",
    }
    assert order_for_handle(d, "order-2") == "ORD-77544"
    assert order_for_handle(d, "ORD-70701") is None
    assert order_for_handle(d, "order-9") is None


def test_masks_phone_numbers_but_not_short_numbers() -> None:
    assert mask_phones("call +966 55 214 7731 now") == "call +966 5• ••• ••31 now"
    assert mask_phones("0552147731") == "+966 5• ••• ••31"
    assert mask_phones("I paid 50 riyals for 5 GB") == "I paid 50 riyals for 5 GB"


def test_masks_a_phone_the_customer_typed_into_their_complaint() -> None:
    """The statement is the customer's own words, and the next visitor shares this one chat."""
    d = engine.create_initial_data(T0)
    for raw in (
        {"type": "chatStep", "step": "order"},
        {
            "type": "escalate",
            "orderId": "ORD-77812",
            "text": "My eSIM is broken, call me on 0552147731",
            "locale": "en",
            "channel": "chat",
        },
    ):
        d = run_command(d, CommandAdapter.validate_python(raw), T0)

    view = customer_view(d)

    assert "0552147731" not in text_of(d)
    assert (
        view.cases[CASE_HANDLE].statement.text == "My eSIM is broken, call me on +966 5• ••• ••31"
    )
    assert view.cases[CASE_HANDLE].statement.locale == "en"
