import threading

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings
from app.store import DemoStore

ORIGIN = "http://localhost:3100"


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(settings=Settings(frontend_origin=ORIGIN), store=DemoStore()))


def test_the_front_end_origin_may_call_the_api(client: TestClient) -> None:
    response = client.options(
        "/api/commands",
        headers={
            "Origin": ORIGIN,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "authorization, content-type",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == ORIGIN
    assert "POST" in response.headers["access-control-allow-methods"]


def test_a_simple_request_from_the_front_end_gets_the_cors_header(client: TestClient) -> None:
    response = client.get("/api/health", headers={"Origin": ORIGIN})

    assert response.headers["access-control-allow-origin"] == ORIGIN


@pytest.mark.parametrize(
    "headers",
    [
        {"Origin": "http://evil.example", "Access-Control-Request-Method": "POST"},
        {"Origin": ORIGIN, "Access-Control-Request-Method": "DELETE"},
        {
            "Origin": ORIGIN,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "x-anything",
        },
    ],
)
def test_other_origins_methods_and_headers_are_refused(
    client: TestClient, headers: dict[str, str]
) -> None:
    response = client.options("/api/commands", headers=headers)

    assert response.status_code == 400
    assert response.headers.get("access-control-allow-origin") != "http://evil.example"


def test_another_origin_gets_no_cors_header(client: TestClient) -> None:
    response = client.get("/api/health", headers={"Origin": "http://evil.example"})

    assert "access-control-allow-origin" not in response.headers


def test_the_app_ticks_the_store_while_it_runs() -> None:
    ticked = threading.Event()

    class WatchedStore(DemoStore):
        def tick(self) -> bool:
            ticked.set()
            return super().tick()

    store = WatchedStore()
    app = create_app(settings=Settings(tick_seconds=0.01), store=store)

    with TestClient(app):
        assert ticked.wait(timeout=5)


@pytest.fixture
def anyio_backend() -> str:
    return "asyncio"


@pytest.mark.anyio
async def test_shutting_down_ends_every_stream() -> None:
    store = DemoStore()
    app = create_app(settings=Settings(tick_seconds=60), store=store)

    with TestClient(app):
        pass

    with store.subscribe() as sub:
        assert await sub.next() is None
