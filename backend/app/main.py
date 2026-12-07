"""The CaseRelay API. Run it from backend/ with `uv run fastapi dev`."""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager

import anyio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routes import aggregator, customer, demo
from app.settings import Settings, get_settings
from app.store import DemoStore, run_ticker


def create_app(settings: Settings | None = None, store: DemoStore | None = None) -> FastAPI:
    settings = settings or get_settings()
    store = store or DemoStore()

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncGenerator[None]:
        """Advances the demo every `tick_seconds` while the server runs, and ends any open streams
        on shutdown. Uvicorn only gets here once connections have closed, so an open browser tab
        holds up a reload or Ctrl+C unless uvicorn runs with --timeout-graceful-shutdown."""
        async with anyio.create_task_group() as tg:
            tg.start_soon(run_ticker, store, settings.tick_seconds)
            try:
                yield
            finally:
                store.close()
                tg.cancel_scope.cancel()

    app = FastAPI(title="CaseRelay", lifespan=lifespan)
    app.state.settings = settings
    app.state.store = store
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_origin],
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )
    for module in (demo, aggregator, customer):
        app.include_router(module.router)
    return app


app = create_app()
