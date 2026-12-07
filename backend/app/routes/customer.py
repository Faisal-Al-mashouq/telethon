"""What the chat customer sees about their case: four plain steps and the updates sent to them.
Never an order ID: they found their order by phone, and an ID means nothing to them."""

from typing import Literal

from fastapi import APIRouter

from app.domain import engine
from app.domain.content import content
from app.domain.engine import TrackerStatus
from app.domain.types import CamelModel, DemoData, Locale
from app.store import StoreDep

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
