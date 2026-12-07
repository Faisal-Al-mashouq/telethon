"""The staff console and demo panel's API: the whole snapshot, commands, and the live stream."""

from collections.abc import AsyncIterable
from typing import Annotated

from fastapi import APIRouter, Body, HTTPException, status
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel

from app.domain.commands import Command
from app.domain.types import DemoData
from app.store import StoreDep, UnknownReference

router = APIRouter(prefix="/api", tags=["demo"])


class Health(BaseModel):
    status: str


@router.get("/health")
def health() -> Health:
    return Health(status="ok")


@router.get("/state", response_model_exclude_none=True)
def get_state(store: StoreDep) -> DemoData:
    return store.snapshot()


@router.post("/commands", response_model_exclude_none=True)
def run_command(cmd: Annotated[Command, Body()], store: StoreDep) -> DemoData:
    """Applies one command as the demo's reviewer, at the server's time, and returns the result."""
    try:
        return store.run(cmd)
    except UnknownReference as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=str(e)) from None


@router.get("/stream", response_class=EventSourceResponse)
async def stream(store: StoreDep) -> AsyncIterable[ServerSentEvent]:
    """A `snapshot` event now and after every change. FastAPI adds a keep-alive comment every 15s.
    Ends when the server shuts down."""
    with store.subscribe() as sub:
        while (data := await sub.next()) is not None:
            yield ServerSentEvent(
                event="snapshot", raw_data=data.model_dump_json(by_alias=True, exclude_none=True)
            )
