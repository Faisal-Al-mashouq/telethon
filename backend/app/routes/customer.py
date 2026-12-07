"""What the chat customer sees about their case: four plain steps and the updates sent to them.
Never an order ID: they found their order by phone, and an ID means nothing to them."""

import logging
from typing import Literal

from fastapi import APIRouter, Request, Response

from app.domain import engine
from app.domain.content import content
from app.domain.engine import TrackerStatus
from app.domain.types import CamelModel, ChatMessageInput, ChatStep, DemoData, Locale
from app.l0.agent import L0Answer, L0Context, l0_answer
from app.l0.llm import Complete, LLMError
from app.l0.rigged import rigged_answer
from app.store import StoreDep

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/customer", tags=["customer"])


class TrackerUpdate(CamelModel):
    kind: Literal["ack", "fixed"]
    body: str
    at: int


class Tracker(CamelModel):
    # Absent until the chat has escalated a case.
    status: TrackerStatus | None = None
    language: Locale
    updates: list[TrackerUpdate]


def _tracker(d: DemoData, now: int) -> Tracker:
    case = d.cases.get(d.chat.case_id) if d.chat.case_id else None
    if case is None:
        return Tracker(language=d.customers[content().chat_customer.id].language, updates=[])
    updates = sorted((n for n in d.notifications if n.case_id == case.id), key=lambda n: n.at)
    return Tracker(
        status=engine.customer_status(case, now),
        language=case.statement.locale,
        updates=[TrackerUpdate(kind=n.kind, body=n.body, at=n.at) for n in updates],
    )


@router.get("/tracker", response_model_exclude_none=True)
def tracker(store: StoreDep) -> Tracker:
    return store.read(_tracker)


class L0Request(CamelModel):
    # The chat's UI language: L0 falls back to it when the customer's own words don't say.
    locale: Locale


class L0Turn(CamelModel):
    messages: list[ChatMessageInput]
    step: ChatStep | None = None


def _l0_context(d: DemoData, now: int) -> L0Context | None:
    """What L0 may know for its next turn, or None when it isn't L0's turn to talk freely."""
    chat = d.chat
    last = chat.messages[-1] if chat.messages else None
    if last is None or last.from_ != "customer":
        return None
    hidden = frozenset([*d.orders, *d.cases, *d.incidents, *d.aggregator_cases])
    if chat.step == "describe":
        return L0Context(step="describe", messages=chat.messages, hidden_ids=hidden)
    if chat.step != "escalated":
        return None
    case = d.cases.get(chat.case_id) if chat.case_id else None
    customer_id = content().chat_customer.id
    return L0Context(
        step="escalated",
        messages=chat.messages,
        orders=[o for o in d.orders.values() if o.customer_id == customer_id],
        status=engine.customer_status(case, now) if case else None,
        updates=[n.body for n in d.notifications if case and n.case_id == case.id],
        hidden_ids=hidden,
    )


@router.post(
    "/l0/reply",
    response_model=L0Turn,
    response_model_exclude_none=True,
    responses={204: {"description": "It isn't L0's turn"}},
)
async def l0_reply(
    body: L0Request, request: Request, response: Response, store: StoreDep
) -> L0Turn | Response:
    """L0's reply to the customer's latest message. The chat appends it itself, like any other
    turn. The model answers when a key is set; without one, or when it fails, the rigged L0 does,
    so the chat always gets a real answer. `X-L0-Source` says which one answered."""
    complete: Complete | None = request.app.state.l0
    ctx = store.read(_l0_context)
    if ctx is None:
        return Response(status_code=204)
    answer: L0Answer | None = None
    if complete is not None:
        try:
            answer = await l0_answer(ctx, complete, body.locale)
        except LLMError as e:
            logger.warning("L0 model failed, the rigged L0 answers instead: %s", e)
    source = "model" if answer is not None else "rigged"
    if answer is None:
        answer = rigged_answer(ctx, body.locale)
    response.headers["X-L0-Source"] = source
    verify = answer.action == "verify"
    message = ChatMessageInput.model_validate(
        {"from": "l0", "text": answer.text, "widget": "phone" if verify else None}
    )
    return L0Turn(messages=[message], step="phone" if verify else None)
