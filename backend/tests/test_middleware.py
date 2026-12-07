import logging
from collections.abc import AsyncGenerator, AsyncIterable
from contextlib import asynccontextmanager

import anyio
import pytest
from fastapi import Body, FastAPI, HTTPException
from fastapi.sse import EventSourceResponse
from fastapi.testclient import TestClient
from starlette.types import Message, Receive, Scope, Send

from app.logs import fields_of
from app.middleware import SECURITY_HEADERS, BodyLimit, CatchAll, RequestLog, SecurityHeaders


def build() -> FastAPI:
    app = FastAPI()

    @app.get("/api/ok")
    def ok() -> dict[str, str]:
        return {"ok": "yes"}

    @app.get("/api/missing")
    def missing() -> None:
        raise HTTPException(404, detail="Unknown case CR-1")

    @app.get("/api/boom")
    def boom() -> None:
        raise RuntimeError("secret internals: /srv/app/db.py line 3")

    @app.get("/api/events", response_class=EventSourceResponse)
    async def events() -> AsyncIterable[dict[str, int]]:
        yield {"n": 1}

    @app.get("/page")
    def page() -> dict[str, str]:
        return {"ok": "yes"}

    app.add_middleware(CatchAll)
    return app


@pytest.fixture
def client() -> TestClient:
    return TestClient(RequestLog(SecurityHeaders(build())), raise_server_exceptions=False)


@pytest.mark.parametrize("path", ["/api/ok", "/api/missing", "/api/boom", "/page", "/nowhere"])
def test_every_response_carries_the_security_headers(client: TestClient, path: str) -> None:
    response = client.get(path)

    for name, value in SECURITY_HEADERS.items():
        assert response.headers[name] == value
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["referrer-policy"] == "no-referrer"
    assert response.headers["x-frame-options"] == "DENY"


def test_api_responses_are_never_cached(client: TestClient) -> None:
    assert client.get("/api/ok").headers["cache-control"] == "no-store"
    assert client.get("/api/missing").headers["cache-control"] == "no-store"
    assert "cache-control" not in client.get("/page").headers


def test_a_stream_keeps_its_own_cache_policy(client: TestClient) -> None:
    with client.stream("GET", "/api/events") as response:
        assert response.headers["cache-control"] == "no-cache"
        assert response.headers["x-content-type-options"] == "nosniff"


def test_an_unhandled_error_is_a_plain_500_that_leaks_nothing(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.INFO):
        response = client.get("/api/boom")

    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error"}
    assert "secret" not in response.text
    errors = [r for r in caplog.records if r.levelno == logging.ERROR]
    assert any(r.exc_info and "secret internals" in str(r.exc_info[1]) for r in errors)


def test_a_4xx_is_logged_at_info_without_a_traceback(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    with caplog.at_level(logging.DEBUG, logger="app.middleware"):
        client.get("/api/missing?phone=0555")

    (rec,) = [r for r in caplog.records if r.name == "app.middleware"]
    assert (rec.levelno, rec.exc_info) == (logging.INFO, None)
    assert fields_of(rec) == {"method": "GET", "path": "/api/missing", "status": 404}


def test_a_5xx_is_logged_as_an_error(client: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.DEBUG, logger="app.middleware"):
        client.get("/api/boom")

    statuses = [
        (r.levelno, fields_of(r).get("status"))
        for r in caplog.records
        if r.name == "app.middleware"
    ]
    assert (logging.ERROR, 500) in statuses


def test_a_success_is_not_logged_here(client: TestClient, caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.DEBUG, logger="app.middleware"):
        client.get("/api/ok")

    assert [r for r in caplog.records if r.name == "app.middleware"] == []


def test_the_lifespan_passes_straight_through() -> None:
    seen: list[str] = []

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncGenerator[None]:
        seen.append("started")
        yield

    app = FastAPI(lifespan=lifespan)
    app.add_middleware(CatchAll)

    with TestClient(RequestLog(SecurityHeaders(app))):
        pass

    assert seen == ["started"]


# ---------------------------------------------------------------- BodyLimit


def limited(max_bytes: int = 10) -> TestClient:
    app = FastAPI()

    @app.post("/api/echo")
    def echo(text: str = Body(embed=True)) -> dict[str, str]:
        return {"text": text}

    app.add_middleware(BodyLimit, max_bytes=max_bytes)
    return TestClient(app)


def test_a_body_within_the_limit_reaches_the_route() -> None:
    response = limited(max_bytes=100).post("/api/echo", json={"text": "hi"})

    assert response.status_code == 200
    assert response.json() == {"text": "hi"}


@pytest.mark.parametrize("chunked", [False, True], ids=["content-length", "chunked"])
def test_a_body_over_the_limit_is_a_json_413(chunked: bool) -> None:
    body = b'{"text": "' + b"x" * 2048 + b'"}'

    response = limited(max_bytes=1024).post(
        "/api/echo",
        content=iter([body]) if chunked else body,
        headers={"Content-Type": "application/json"},
    )

    assert response.status_code == 413
    assert response.json() == {"detail": "Request body over the 1 KiB limit"}


def test_a_declared_length_over_the_limit_never_reaches_the_route() -> None:
    reached: list[bool] = []
    app = FastAPI()

    @app.post("/api/anything")
    def anything() -> None:
        reached.append(True)

    app.add_middleware(BodyLimit, max_bytes=4)

    response = TestClient(app).post("/api/anything", content=b"12345")

    assert response.status_code == 413
    assert reached == []


def test_a_body_over_the_limit_after_the_response_started_reads_as_a_disconnect() -> None:
    """A stream starts without reading the body, then listens for the client leaving. Past the
    limit it hears a disconnect: a 413 can't be sent now, and raising would look like a crash."""
    received: list[Message] = []

    async def app(scope: Scope, receive: Receive, send: Send) -> None:
        await send({"type": "http.response.start", "status": 200, "headers": []})
        received.append(await receive())
        await send({"type": "http.response.body", "body": b""})

    async def receive() -> Message:
        return {"type": "http.request", "body": b"12345", "more_body": True}

    async def send(message: Message) -> None:
        pass

    scope: Scope = {"type": "http", "method": "GET", "path": "/api/stream", "headers": []}
    anyio.run(BodyLimit(app, max_bytes=4), scope, receive, send)

    assert received == [{"type": "http.disconnect"}]
