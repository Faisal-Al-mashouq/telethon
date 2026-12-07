"""ASGI middleware for every response: security headers, error logging, a body limit and a safe 500.

`SecurityHeaders` and `RequestLog` wrap the whole app (see `CaseRelayAPI` in main.py), so they also
see the responses FastAPI sends before any user middleware runs. `BodyLimit` and `CatchAll` sit
inside CORS, so a 413 or a 500 still carries the CORS headers and the front end can read it.
"""

import logging

from fastapi import HTTPException, status
from fastapi.responses import JSONResponse
from starlette.datastructures import Headers, MutableHeaders
from starlette.requests import Request
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.logs import fields

logger = logging.getLogger(__name__)

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
}
INTERNAL_ERROR = {"detail": "Internal server error"}


def _is_api(scope: Scope) -> bool:
    path: str = scope["path"]
    return path == "/api" or path.startswith("/api/")


class SecurityHeaders:
    """Adds `SECURITY_HEADERS` to every response, and `Cache-Control: no-store` to API responses
    that don't set their own (the event stream sends `no-cache`)."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        api = _is_api(scope)

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                for name, value in SECURITY_HEADERS.items():
                    headers.setdefault(name, value)
                if api:
                    headers.setdefault("Cache-Control", "no-store")
            await send(message)

        await self.app(scope, receive, send_with_headers)


class RequestLog:
    """Logs each refused request at info and each failed one as an error. Successes are left to
    uvicorn's access log. Only the method, path and status: never the query or the body."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        status = 0

        async def send_and_watch(message: Message) -> None:
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        await self.app(scope, receive, send_and_watch)
        if status >= 500:
            level, msg = logging.ERROR, "request failed"
        elif status >= 400:
            level, msg = logging.INFO, "request refused"
        else:
            return
        logger.log(
            level, msg, extra=fields(method=scope["method"], path=scope["path"], status=status)
        )


# The methods whose routes read a request body.
_BODY_METHODS = frozenset({"POST", "PUT", "PATCH"})


class BodyLimit:
    """Refuses a request body over `max_bytes` with a JSON 413, like any other refusal.

    A declared Content-Length over the limit is refused before the app runs. A body without one
    (chunked) is counted as the route reads it, and the read raises an `HTTPException` that
    FastAPI answers as usual. A request whose body no route reads (a GET to the stream, say)
    hears a disconnect instead. Either way it is a plain refusal, never an error. (FastAPI's own
    `max_body_size` answers in plain text, outside CORS, and leaves an exception that looks like a
    crash after the 413 is sent.)"""

    def __init__(self, app: ASGIApp, max_bytes: int) -> None:
        self.app = app
        self.max_bytes = max_bytes
        self.detail = f"Request body over the {max_bytes // 1024} KiB limit"

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        declared = Headers(scope=scope).get("content-length", "")
        if declared.isdigit() and int(declared) > self.max_bytes:
            too_large = JSONResponse({"detail": self.detail}, status.HTTP_413_CONTENT_TOO_LARGE)
            await too_large(scope, receive, send)
            return
        read = 0
        started = False

        async def send_and_watch(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        async def receive_within_limit() -> Message:
            nonlocal read
            message = await receive()
            if message["type"] == "http.request":
                read += len(message.get("body", b""))
                if read > self.max_bytes:
                    # Only a route reading its body can still answer with a 413. Anything else
                    # here is a response listening for the client leaving (the stream): past the
                    # limit, the client counts as gone.
                    if started or scope["method"] not in _BODY_METHODS:
                        return {"type": "http.disconnect"}
                    raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, detail=self.detail)
            return message

        await self.app(scope, receive_within_limit, send_and_watch)


class CatchAll:
    """Turns an unhandled error into `INTERNAL_ERROR` with a 500, and logs it with its traceback.
    The client never sees the error's text."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        started = False

        async def send_and_watch(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, receive, send_and_watch)
        except Exception:
            logger.exception(
                "unhandled error", extra=fields(method=scope["method"], path=scope["path"])
            )
            if not started:
                await JSONResponse(INTERNAL_ERROR, status_code=500)(scope, receive, send)


async def internal_error(_: Request, __: Exception) -> JSONResponse:
    """The app's last-resort handler, for an error outside `CatchAll`."""
    return JSONResponse(INTERNAL_ERROR, status_code=500)
