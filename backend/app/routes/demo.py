"""The staff console and demo panel's API: the whole snapshot, commands, and the live stream."""

import logging
from collections.abc import AsyncIterable
from typing import Annotated

import anyio
from fastapi import APIRouter, Body, HTTPException, Response, status
from fastapi.responses import JSONResponse
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel

from app.domain.commands import Command
from app.domain.types import DemoData
from app.logs import fields
from app.settings import SettingsDep
from app.store import (
    CommandConflict,
    DemoFull,
    InvalidCommand,
    StoreDep,
    UnknownReference,
    Versioned,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["demo"])

# The revision of the snapshot a response carries: 1 for the state the server started from, one
# more per change. Stream events carry the same number as their `id`.
REVISION_HEADER = "X-State-Revision"
# How long EventSource waits before reconnecting once a stream ends.
RECONNECT_MS = 2000


# What a command's log line may carry: its ids, never a name, phone, note or free text.
_LOGGED_IDS = ("case_id", "aggregator_case_id", "order_id", "scenario_id")


def _log_command(cmd: Command, revision: int) -> None:
    ids = {name: v for name in _LOGGED_IDS if (v := getattr(cmd, name, None)) is not None}
    logger.info("command", extra=fields(type=cmd.type, **ids, revision=revision))


def _with_revision(response: Response, state: Versioned) -> DemoData:
    response.headers[REVISION_HEADER] = str(state.revision)
    return state.data


class Health(BaseModel):
    status: str


@router.get("/health")
def health() -> Health:
    return Health(status="ok")


@router.get("/state", response_model_exclude_none=True)
def get_state(store: StoreDep, response: Response) -> DemoData:
    return _with_revision(response, store.current())


@router.post("/commands", response_model=DemoData, response_model_exclude_none=True)
def run_command(
    cmd: Annotated[Command, Body()], store: StoreDep, response: Response
) -> DemoData | JSONResponse:
    """Applies one command as the demo's reviewer, at the server's time, and returns the result.

    404: it names a case, aggregator case or order the demo doesn't have. 422: it can't apply to
    the case as it stands. 409: a decision the case has moved past, or the demo is full (with
    `"code": "demo_full"`, since only a reset helps). Running a toggle, `reveal` or a chat command
    twice is a 200 that keeps the revision."""
    try:
        state = store.execute(cmd)
    except UnknownReference as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=str(e)) from None
    except InvalidCommand as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, detail=str(e)) from None
    except DemoFull as e:
        body = {"detail": str(e), "code": "demo_full"}
        return JSONResponse(body, status_code=status.HTTP_409_CONFLICT)
    except CommandConflict as e:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=str(e)) from None
    _log_command(cmd, state.revision)
    return _with_revision(response, state)


@router.get("/stream", response_class=EventSourceResponse)
async def stream(store: StoreDep, settings: SettingsDep) -> AsyncIterable[ServerSentEvent]:
    """A `snapshot` event now and after every change, each with its revision as the `id`. The
    first also sets EventSource's reconnect delay. FastAPI adds a keep-alive comment every 15s.

    Ends when the server shuts down, or after STREAM_MAX_SECONDS, when the browser reconnects
    and starts again from the latest snapshot. That limit keeps a reload or a deploy from
    waiting on a tab that never closes, and spreads long-lived connections across restarts."""
    retry: int | None = RECONNECT_MS
    deadline = anyio.current_time() + settings.stream_max_seconds
    with store.subscribe() as sub:
        while True:
            state = None
            # No yield inside the cancel scope: it must not span the consumer's code.
            with anyio.move_on_after(deadline - anyio.current_time()):
                state = await sub.next()
            if state is None:
                return
            yield ServerSentEvent(
                event="snapshot",
                id=str(state.revision),
                retry=retry,
                raw_data=state.data.model_dump_json(by_alias=True, exclude_none=True),
            )
            retry = None
