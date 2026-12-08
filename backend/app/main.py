"""The CaseRelay API. Run it from backend/ with

    uv run uvicorn app.main:app --reload --port 8000 --timeout-graceful-shutdown 1

One process only (`--workers 1`): the demo's state lives in this process's memory.
"""

import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import anyio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.types import ASGIApp

from app.l0.llm import CallBudget, ChatCompletions, Complete
from app.l1.runs import InvestigationRuns
from app.logs import configure_logging
from app.middleware import BodyLimit, CatchAll, RequestLog, SecurityHeaders, internal_error
from app.persistence import StateFile, StateWriter
from app.rate_limit import TokenBucket
from app.routes import aggregator, customer, demo, investigations
from app.routes import sentinel as sentinel_routes
from app.sentinel.runtime import FAST_LOOP_S, SentinelRuntime, run_sentinel_loop
from app.settings import Settings, get_settings
from app.store import DemoStore, run_ticker

logger = logging.getLogger(__name__)

MAX_BODY_BYTES = 64 * 1024


class CaseRelayAPI(FastAPI):
    """FastAPI with security headers and error logging around the whole stack, so they also cover
    the responses FastAPI sends before user middleware runs."""

    def build_middleware_stack(self) -> ASGIApp:
        return RequestLog(SecurityHeaders(super().build_middleware_stack()))


def open_store(settings: Settings) -> tuple[DemoStore, StateWriter | None]:
    """A fresh store, or with STATE_FILE set, the saved one plus the writer that keeps it saved."""
    if settings.state_file is None:
        return DemoStore(), None
    file = StateFile(settings.state_file)
    writer = StateWriter(file)
    saved = file.load()
    if saved is None:
        return DemoStore(on_change=writer.submit), writer
    return DemoStore(data=saved.data, revision=saved.revision, on_change=writer.submit), writer


# Model calls the customer chat may make a minute, across every visitor. Past it, L0 answers by its
# rules until the minute rolls over: a busy demo stays up and the provider's quota lasts.
L0_CALLS_PER_MINUTE = 30
# Every visitor's chat commands share one bucket. A whole chat walk with two tabs open takes about
# 33 tokens (an escalation costs 10), so two visitors back to back fit the burst. A scripted flood
# (chatReset, chatStep, escalate: 12 tokens a case) opens at most 5 cases a minute after it.
CUSTOMER_COMMANDS_BURST = 80
CUSTOMER_COMMANDS_PER_MINUTE = 60


def l0_model(settings: Settings) -> Complete | None:
    """The model behind L0, or None (rule-based L0) when no key is set."""
    if not settings.l0_api_key:
        return None
    return ChatCompletions(settings.l0_base_url, settings.l0_api_key, settings.l0_model)


def create_app(
    settings: Settings | None = None,
    store: DemoStore | None = None,
    l0: Complete | None = None,
    l1: Complete | None = None,
    sentinel: SentinelRuntime | None = None,
    customer_commands: TokenBucket | None = None,
) -> FastAPI:
    """The API. A given `store` is used as is, without STATE_FILE (tests drive their own).
    A given `l0` or `l1` replaces the model from the settings. L1 shares L0's model settings.
    A given `sentinel` runtime is used as is (tests tick it themselves); otherwise one is built,
    cheaply: Sentinel generates its world only when first used.
    A given `customer_commands` bucket replaces the default limit on POST /api/customer/commands."""
    settings = settings or get_settings()
    runtime = sentinel or SentinelRuntime(
        cost_per_contact_sar=settings.sentinel_cost_per_contact_sar
    )
    writer: StateWriter | None = None
    if store is None:
        store, writer = open_store(settings)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncGenerator[None]:
        """Advances the demo every `tick_seconds` while the server runs, and ends any open streams
        on shutdown. Uvicorn only gets here once connections have closed, so an open browser tab
        holds up a reload or Ctrl+C unless uvicorn runs with --timeout-graceful-shutdown."""
        if writer is not None:
            writer.start()
            writer.submit(store.current())
        try:
            async with anyio.create_task_group() as tg:
                tg.start_soon(run_ticker, store, settings.tick_seconds)
                tg.start_soon(run_sentinel_loop, runtime, FAST_LOOP_S)
                try:
                    yield
                finally:
                    store.close()
                    runtime.close()
                    await app.state.l1_runs.aclose()
                    tg.cancel_scope.cancel()
        finally:
            if writer is not None:
                await anyio.to_thread.run_sync(writer.close)

    if settings.web_concurrency > 1:
        logger.warning(
            "WEB_CONCURRENCY=%d but the demo keeps its state in one process; run with --workers 1",
            settings.web_concurrency,
        )
    hide_docs = settings.environment == "production"
    app = CaseRelayAPI(
        title="CaseRelay",
        lifespan=lifespan,
        exception_handlers={Exception: internal_error},
        docs_url=None if hide_docs else "/docs",
        redoc_url=None if hide_docs else "/redoc",
        openapi_url=None if hide_docs else "/openapi.json",
    )
    app.state.settings = settings
    app.state.store = store
    app.state.sentinel = runtime
    customer_l0 = l0_model(settings)
    app.state.l0 = (
        l0
        if l0 is not None
        else (CallBudget(customer_l0, L0_CALLS_PER_MINUTE) if customer_l0 else None)
    )
    app.state.customer_commands = customer_commands or TokenBucket(
        CUSTOMER_COMMANDS_BURST, CUSTOMER_COMMANDS_PER_MINUTE
    )
    l1_complete = l1 if l1 is not None else l0_model(settings)
    agent_model = settings.l0_model if l1_complete is not None else None
    app.state.agent_model = agent_model
    app.state.l1_runs = InvestigationRuns(store, l1_complete, agent_model)
    # Added before CORS, so CORS wraps them and the front end can still read a 413 or a 500.
    app.add_middleware(CatchAll)
    app.add_middleware(BodyLimit, max_bytes=MAX_BODY_BYTES)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.frontend_origins),
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
        expose_headers=[demo.REVISION_HEADER],
    )
    for module in (demo, aggregator, customer, investigations, sentinel_routes):
        app.include_router(module.router)
    return app


def served_app() -> FastAPI:
    """The app uvicorn serves: logging set up from LOG_LEVEL first, so startup is logged too."""
    settings = get_settings()
    configure_logging(settings.log_level)
    return create_app(settings)


app = served_app()
