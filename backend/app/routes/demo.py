"""The staff console and demo panel's API: the whole snapshot, commands, and the live stream."""

import logging
import os
from collections.abc import AsyncIterable, Callable
from typing import Annotated

import anyio
from fastapi import APIRouter, Body, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel

from app.domain.commands import Command
from app.domain.content import content
from app.domain.types import DemoData
from app.logs import fields
from app.settings import Settings, SettingsDep
from app.store import (
    CommandConflict,
    DemoFull,
    DemoStore,
    Guard,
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


# What a command's log line may carry: its ids and who acted, never a name, phone, note or text.
_LOGGED_IDS = ("case_id", "aggregator_case_id", "order_id", "scenario_id")
# Commands the server takes as the demo's signed-in reviewer: the log names them as the actor.
_AS_REVIEWER = frozenset(
    {"approve", "edit", "reject", "reassign", "reveal", "markFixed", "stopAutoJoin"}
)


def _actor(cmd: Command) -> str | None:
    if (by := getattr(cmd, "by", None)) is not None:
        return by
    if cmd.type in _AS_REVIEWER:
        return content().constants.current_reviewer
    return None


def _log_command(cmd: Command, revision: int) -> None:
    ids = {name: v for name in _LOGGED_IDS if (v := getattr(cmd, name, None)) is not None}
    if (by := _actor(cmd)) is not None:
        ids["by"] = by
    logger.info("command", extra=fields(type=cmd.type, **ids, revision=revision))


def apply_command(
    store: DemoStore, cmd: Command, guard: Guard | None = None
) -> Versioned | JSONResponse:
    """Runs one command and logs it, or raises the HTTP error that says why it can't run.

    404: it names a case, aggregator case or order the demo doesn't have. 422: it can't apply to
    the case as it stands. 409: a decision the case has moved past, or the demo is full (with
    `"code": "demo_full"`, since only a reset helps)."""
    try:
        state = store.execute(cmd, guard)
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
    return state


def _with_revision(response: Response, state: Versioned) -> DemoData:
    response.headers[REVISION_HEADER] = str(state.revision)
    return state.data


class Health(BaseModel):
    status: str
    # The model L0 and L1 call, or None: no key, so L0 is rule-based and L1 scripted.
    model: str | None
    # The commit and branch scripts/demo.ps1 started the server from; left out when not set.
    commit: str | None = None
    branch: str | None = None


@router.get("/health", response_model_exclude_unset=True)
def health(request: Request) -> Health:
    build = {
        key: value
        for key, name in (("commit", "CASERELAY_COMMIT"), ("branch", "CASERELAY_BRANCH"))
        if (value := os.environ.get(name, "").strip())
    }
    return Health(status="ok", model=request.app.state.agent_model, **build)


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
    state = apply_command(store, cmd)
    if isinstance(state, JSONResponse):
        return state
    return _with_revision(response, state)


def _full(data: DemoData) -> str:
    return data.model_dump_json(by_alias=True, exclude_none=True)


@router.get("/stream", response_class=EventSourceResponse)
async def stream(store: StoreDep, settings: SettingsDep) -> AsyncIterable[ServerSentEvent]:
    """A `snapshot` event now and after every change, each with its revision as the `id`. The
    first also sets EventSource's reconnect delay. FastAPI adds a keep-alive comment every 15s.

    Ends when the server shuts down, or after STREAM_MAX_SECONDS, when the browser reconnects
    and starts again from the latest snapshot. That limit keeps a reload or a deploy from
    waiting on a tab that never closes, and spreads long-lived connections across restarts."""
    async for event in snapshot_events(store, settings, _full):
        yield event


async def snapshot_events(
    store: DemoStore, settings: Settings, render: Callable[[DemoData], str]
) -> AsyncIterable[ServerSentEvent]:
    """The snapshot stream, each state rendered as `render` shows it to its audience."""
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
                raw_data=render(state.data),
            )
            retry = None
