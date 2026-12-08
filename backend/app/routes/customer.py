"""What the chat customer's browser talks to: their own view of the demo, the chat's commands,
the tracker and L0. Never an order ID: they found their order by phone, and an ID means nothing
to them. Nothing here reads or changes another customer's records."""

import logging
from collections.abc import AsyncIterable
from typing import Annotated, Literal

import anyio
from fastapi import APIRouter, Body, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import Field

from app.customer_view import CustomerView, customer_view, order_for_handle
from app.domain import engine
from app.domain.commands import (
    MAX_CHAT_TOTAL,
    ChatAppendCommand,
    ChatInput,
    ChatResetCommand,
    ChatStepCommand,
    EscalateCommand,
    NonBlankText,
)
from app.domain.content import content
from app.domain.engine import TrackerStatus
from app.domain.types import (
    CamelModel,
    Channel,
    ChatMessageInput,
    ChatStep,
    DemoData,
    Locale,
)
from app.l0.agent import L0Answer, L0Context, l0_answer
from app.l0.llm import Complete, LLMError
from app.l0.rigged import rigged_answer
from app.routes.demo import REVISION_HEADER, apply_command, snapshot_events
from app.settings import SettingsDep
from app.store import StoreDep, Versioned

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


# ---------------------------------------------------------------- the customer's own view


def _view(data: DemoData) -> str:
    return customer_view(data).model_dump_json(by_alias=True, exclude_none=True)


def _with_revision(response: Response, state: Versioned) -> CustomerView:
    response.headers[REVISION_HEADER] = str(state.revision)
    return customer_view(state.data)


@router.get("/state", response_model_exclude_none=True)
def state(store: StoreDep, response: Response) -> CustomerView:
    """The chat customer's own records, shaped like the demo snapshot: see `customer_view`."""
    return _with_revision(response, store.current())


@router.get("/stream", response_class=EventSourceResponse)
async def stream(store: StoreDep, settings: SettingsDep) -> AsyncIterable[ServerSentEvent]:
    """`/api/stream` for the customer: the same events and revisions, each the customer's view."""
    async for event in snapshot_events(store, settings, _view):
        yield event


class CustomerEscalateCommand(CamelModel):
    """`escalate` as the customer sends it: the order by the handle their view gave it."""

    type: Literal["escalate"] = "escalate"
    order_id: str
    text: NonBlankText
    locale: Locale
    channel: Channel


CustomerCommand = Annotated[
    ChatAppendCommand | ChatStepCommand | ChatResetCommand | CustomerEscalateCommand,
    Field(discriminator="type"),
]


def _unknown_order(handle: str) -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, detail=f"Unknown order {handle}")


def _with_order_ids(
    d: DemoData, cmd: CustomerCommand
) -> ChatAppendCommand | ChatStepCommand | ChatResetCommand | EscalateCommand:
    """The command with the customer's order handles swapped for the orders they stand for."""
    match cmd:
        case CustomerEscalateCommand():
            order_id = order_for_handle(d, cmd.order_id)
            if order_id is None:
                raise _unknown_order(cmd.order_id)
            fields = cmd.model_dump(exclude={"order_id", "type"})
            return EscalateCommand(order_id=order_id, **fields)
        case ChatAppendCommand():
            messages: list[ChatInput] = []
            for m in cmd.messages:
                handle = (m.vars or {}).get("orderId")
                if handle is not None:
                    order_id = order_for_handle(d, handle)
                    if order_id is None:
                        raise _unknown_order(handle)
                    m = m.model_copy(update={"vars": {**(m.vars or {}), "orderId": order_id}})
                messages.append(m)
            return cmd.model_copy(update={"messages": messages})
        case _:
            return cmd


@router.post("/commands", response_model=CustomerView, response_model_exclude_none=True)
def run_customer_command(
    cmd: Annotated[CustomerCommand, Body()], store: StoreDep, response: Response
) -> CustomerView | JSONResponse:
    """The chat's own commands: chatAppend, chatStep, chatReset and escalate, with orders named by
    their handles. Any other command is a 422. Answers with the customer's view, and refuses what
    POST /api/commands refuses, with the same codes."""
    applied = apply_command(store, store.read(lambda d, _now: _with_order_ids(d, cmd)))
    if isinstance(applied, JSONResponse):
        return applied
    return _with_revision(response, applied)


# ---------------------------------------------------------------- the tracker


@router.get("/tracker", response_model_exclude_none=True)
def tracker(store: StoreDep) -> Tracker:
    return store.read(_tracker)


class L0Request(CamelModel):
    # The chat's UI language: L0 falls back to it when the customer's own words don't say.
    locale: Locale
    # L0 waits at least this long before its answer lands, so it reads like a person typing.
    delay_ms: int = Field(0, ge=0, le=3000)


class L0Turn(CamelModel):
    messages: list[ChatMessageInput]
    step: ChatStep | None = None


def _last_id(d: DemoData) -> str | None:
    return d.chat.messages[-1].id if d.chat.messages else None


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
    """L0's reply to the customer's latest message, added to the chat by the server and returned.
    Only the server writes L0's own words, so no client can speak in its voice. The model answers
    when a key is set; without one, or when it fails, the rigged L0 does, so the chat always gets
    a real answer. `X-L0-Source` says which one answered. 204: it isn't L0's turn, or the chat
    moved on while L0 thought (another tab answered, or the customer spoke again)."""
    complete: Complete | None = request.app.state.l0
    started = anyio.current_time()
    ctx, answering = store.read(lambda d, now: (_l0_context(d, now), _last_id(d)))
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
    step: ChatStep | None = "phone" if verify else None
    await anyio.sleep(max(0.0, started + body.delay_ms / 1000 - anyio.current_time()))

    def land(d: DemoData, now: int) -> tuple[DemoData, bool]:
        if _last_id(d) != answering or len(d.chat.messages) >= MAX_CHAT_TOTAL:
            return d, False
        after = engine.chat_append(d, [message], now)
        return (engine.chat_set_step(after, step) if step else after), True

    if not store.update(land):
        return Response(status_code=204)
    return L0Turn(messages=[message], step=step)
