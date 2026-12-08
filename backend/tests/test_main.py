import json
import logging
import threading
import time
from pathlib import Path
from typing import Any

import anyio
import pytest
from fastapi.testclient import TestClient

from app.domain.types import DemoData
from app.logs import KeyValueFormatter
from app.main import create_app, served_app
from app.sentinel.runtime import SentinelRuntime
from app.settings import Settings, get_settings
from app.store import DemoStore
from tests.routes.conftest import NOVA, RAWABI, FakeClock, bearer
from tests.story import load_story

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


def test_the_front_end_may_read_the_state_revision_header(client: TestClient) -> None:
    response = client.get("/api/state", headers={"Origin": ORIGIN})

    assert response.headers["access-control-expose-headers"] == "X-State-Revision"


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
    sentinel = SentinelRuntime(background=False)
    app = create_app(settings=Settings(tick_seconds=60), store=store, sentinel=sentinel)

    with TestClient(app):
        pass

    with store.subscribe() as sub:
        assert await sub.next() is None
    async with sentinel.subscribe() as sentinel_sub:
        assert await sentinel_sub.next() is None


def test_shutting_down_ends_an_open_sentinel_stream() -> None:
    sentinel = SentinelRuntime(background=False)
    app = create_app(settings=Settings(tick_seconds=60), store=DemoStore(), sentinel=sentinel)
    ended = threading.Event()

    with TestClient(app) as client:

        def read() -> None:
            # Ending is what counts: a clean end or the transport closing under it.
            try:
                with client.stream("GET", "/api/sentinel/stream") as response:
                    for _ in response.iter_lines():
                        pass
            except Exception:
                pass
            finally:
                ended.set()

        reader = threading.Thread(target=read, daemon=True)
        reader.start()
        deadline = time.monotonic() + 5
        while sentinel.subscriber_count == 0 and time.monotonic() < deadline:
            time.sleep(0.01)
        assert sentinel.subscriber_count == 1
    assert ended.wait(timeout=5)


def test_the_app_runs_the_sentinel_loop_once_sentinel_is_in_use() -> None:
    ticked = threading.Event()

    class WatchedRuntime(SentinelRuntime):
        def tick(self) -> bool:
            changed = super().tick()
            if self.engine.ready:
                ticked.set()
            return changed

    sentinel = WatchedRuntime(background=False)
    app = create_app(settings=Settings(tick_seconds=60), store=DemoStore(), sentinel=sentinel)

    with TestClient(app) as client:
        assert client.get("/api/sentinel/state").status_code == 200
        assert ticked.wait(timeout=5)


def test_create_app_builds_a_lazy_sentinel_with_the_cost_setting() -> None:
    app = create_app(settings=Settings(sentinel_cost_per_contact_sar=30.0), store=DemoStore())
    runtime = app.state.sentinel
    assert not runtime.engine.ready
    assert runtime.cost_per_contact_sar == 30.0


def saved_revision(path: Path) -> int:
    return json.loads(path.read_text(encoding="utf-8"))["revision"]


def test_with_a_state_file_the_demo_survives_a_restart(tmp_path: Path) -> None:
    settings = Settings(tick_seconds=60, state_file=tmp_path / "state.json")
    first = create_app(settings=settings)

    with TestClient(first) as client:
        client.post("/api/commands", json={"type": "trigger", "scenarioId": 5})
        before = client.get("/api/state")

    with TestClient(create_app(settings=settings)) as client:
        after = client.get("/api/state")
        assert after.headers["X-State-Revision"] == before.headers["X-State-Revision"] == "2"
        assert after.json() == before.json()
        moved = client.post("/api/commands", json={"type": "trigger", "scenarioId": 1})
        assert moved.headers["X-State-Revision"] == "3"


def test_shutting_down_writes_the_latest_state(tmp_path: Path) -> None:
    path = tmp_path / "state.json"
    app = create_app(settings=Settings(tick_seconds=60, state_file=path))

    with TestClient(app) as client:
        for _ in range(5):
            client.post("/api/commands", json={"type": "trigger", "scenarioId": 1})
        revision = client.get("/api/state").headers["X-State-Revision"]

    assert saved_revision(path) == int(revision) == 6


def test_a_reset_is_saved_too(tmp_path: Path) -> None:
    path = tmp_path / "state.json"
    settings = Settings(tick_seconds=60, state_file=path)

    with TestClient(create_app(settings=settings)) as client:
        client.post("/api/commands", json={"type": "spawn", "count": 5, "scenarioId": 1})
        reset = client.post("/api/commands", json={"type": "reset"}).json()

    with TestClient(create_app(settings=settings)) as client:
        assert client.get("/api/state").json() == reset


def test_a_corrupt_state_file_starts_the_demo_fresh(tmp_path: Path) -> None:
    path = tmp_path / "state.json"
    path.write_text("{oops", encoding="utf-8")

    with TestClient(create_app(settings=Settings(tick_seconds=60, state_file=path))) as client:
        assert client.get("/api/state").headers["X-State-Revision"] == "1"

    assert len(list(tmp_path.glob("state.json.corrupt-*"))) == 1
    assert saved_revision(path) == 1


def test_without_a_state_file_nothing_is_written(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)

    with TestClient(create_app(settings=Settings(tick_seconds=60))) as client:
        client.post("/api/commands", json={"type": "trigger", "scenarioId": 1})

    assert list(tmp_path.iterdir()) == []


# ---------------------------------------------------------------- request safety

PROD_TOKENS = {"n" * 32: "nova", "r" * 32: "rawabi"}


def test_every_response_carries_the_security_headers(client: TestClient) -> None:
    for response in (client.get("/api/state"), client.get("/api/nowhere"), client.get("/docs")):
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["referrer-policy"] == "no-referrer"
        assert response.headers["x-frame-options"] == "DENY"
    assert client.get("/api/state").headers["cache-control"] == "no-store"


def test_a_body_over_64_kib_is_refused(client: TestClient) -> None:
    text = "x" * (64 * 1024)
    body = {"type": "chatAppend", "messages": [{"from": "customer", "text": text}]}

    response = client.post("/api/commands", json=body)

    assert response.status_code == 413
    assert response.headers["x-content-type-options"] == "nosniff"


OVER_THE_LIMIT = b"x" * (64 * 1024 + 1)


@pytest.mark.parametrize(
    "body",
    [
        pytest.param(OVER_THE_LIMIT, id="content-length"),
        pytest.param(iter([OVER_THE_LIMIT[:40_000], OVER_THE_LIMIT[40_000:]]), id="chunked"),
    ],
)
def test_an_oversized_body_is_a_json_413_the_front_end_can_read(
    client: TestClient, body: Any
) -> None:
    headers = {"Origin": ORIGIN, "Content-Type": "application/json"}

    response = client.post("/api/commands", content=body, headers=headers)

    assert response.status_code == 413
    assert response.json() == {"detail": "Request body over the 64 KiB limit"}
    assert response.headers["access-control-allow-origin"] == ORIGIN
    assert response.headers["x-content-type-options"] == "nosniff"


@pytest.mark.parametrize("chunked", [False, True], ids=["content-length", "chunked"])
def test_an_oversized_body_logs_nothing_above_info(
    client: TestClient, caplog: pytest.LogCaptureFixture, chunked: bool
) -> None:
    body = iter([OVER_THE_LIMIT]) if chunked else OVER_THE_LIMIT

    with caplog.at_level(logging.DEBUG):
        client.post("/api/commands", content=body, headers={"Content-Type": "application/json"})

    assert [r.getMessage() for r in caplog.records if r.levelno > logging.INFO] == []


def test_a_body_under_the_limit_is_read(client: TestClient) -> None:
    body = b'{"type": "chatReset"}' + b" " * 60_000
    json_type = {"Content-Type": "application/json"}

    response = client.post("/api/commands", content=body, headers=json_type)

    assert response.status_code == 200


def test_an_unexpected_error_is_a_500_that_hides_its_cause(
    caplog: pytest.LogCaptureFixture,
) -> None:
    def boom() -> None:
        raise RuntimeError("password=hunter2 at /srv/app/store.py")

    app = create_app(settings=Settings(frontend_origin=ORIGIN), store=DemoStore())
    app.add_api_route("/api/boom", boom)
    quiet = TestClient(app, raise_server_exceptions=False)

    with caplog.at_level(logging.ERROR):
        response = quiet.get("/api/boom", headers={"Origin": ORIGIN})

    assert response.status_code == 500
    assert response.json() == {"detail": "Internal server error"}
    assert response.headers["access-control-allow-origin"] == ORIGIN
    assert "hunter2" not in response.text
    assert any(r.exc_info for r in caplog.records if r.levelno == logging.ERROR)


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_the_api_docs_are_served_in_development(client: TestClient, path: str) -> None:
    assert client.get(path).status_code == 200


@pytest.mark.parametrize("path", ["/docs", "/redoc", "/openapi.json"])
def test_production_hides_the_api_docs(path: str) -> None:
    settings = Settings(
        environment="production",
        frontend_origin="https://caserelay.example.com",
        aggregator_tokens=PROD_TOKENS,
    )
    client = TestClient(create_app(settings=settings, store=DemoStore()))

    assert client.get(path).status_code == 404
    assert client.get("/api/health").status_code == 200


def test_more_than_one_worker_is_warned_about(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.WARNING, logger="app.main"):
        create_app(settings=Settings(web_concurrency=4), store=DemoStore())

    assert "WEB_CONCURRENCY=4" in caplog.text
    assert "--workers 1" in caplog.text


def test_one_worker_is_not_warned_about(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level(logging.WARNING, logger="app.main"):
        create_app(settings=Settings(), store=DemoStore())

    assert caplog.records == []


def test_the_served_app_configures_logging_from_the_environment(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    root = logging.getLogger()
    saved = (root.level, list(root.handlers))
    monkeypatch.setenv("LOG_LEVEL", "debug")
    get_settings.cache_clear()
    try:
        served_app()

        assert root.level == logging.DEBUG
        assert any(isinstance(h.formatter, KeyValueFormatter) for h in root.handlers)
    finally:
        root.setLevel(saved[0])
        root.handlers[:] = saved[1]
        get_settings.cache_clear()


# ---------------------------------------------------------------- no personal data in the logs


def test_a_full_story_run_logs_no_personal_data(caplog: pytest.LogCaptureFixture) -> None:
    story = load_story()
    clock = FakeClock(story["t0"])
    store = DemoStore(now=clock, data=DemoData.model_validate(story["initial"]))
    settings = Settings(aggregator_tokens={NOVA: "nova", RAWABI: "rawabi"})
    client = TestClient(create_app(settings=settings, store=store))
    sensitive: set[str] = set()

    def remember(data: DemoData) -> None:
        for person in data.customers.values():
            sensitive.update({person.name.en, person.name.ar, person.phone, person.phone[-9:]})
        sensitive.update(m.text for m in data.chat.messages if m.from_ == "customer" and m.text)

    with caplog.at_level(logging.DEBUG):
        for step in story["steps"]:
            clock.t = story["t0"] + step["at"]
            if step.get("tick"):
                store.tick()
            else:
                response = client.post("/api/commands", json=step["command"])
                if step["command"].get("text"):
                    sensitive.add(step["command"]["text"])
                # The story's one decision that changes nothing (approving a case with no owner)
                # is a 409 over HTTP; every other step is a 200.
                changed = step["delta"].get("replace") or step["delta"].get("records")
                assert response.status_code == (200 if changed else 409), response.text
            remember(store.snapshot())
            if step.get("command", {}).get("type") == "approve":
                exercise_the_aggregator_api(client)
        client.post("/api/commands", json={"type": "reject", "caseId": "CR-24811", "reason": ""})
        client.get("/api/aggregator/cases", headers=bearer("not-a-token"))

    assert len(sensitive) > 20
    lines = [KeyValueFormatter().format(r) for r in caplog.records]
    assert any("msg=command" in line for line in lines)
    assert any('msg="aggregator call"' in line for line in lines)
    leaked = sorted(s for s in sensitive if s and any(s in line for line in lines))
    assert leaked == []


def exercise_the_aggregator_api(client: TestClient) -> None:
    for token in (NOVA, RAWABI):
        for case in client.get("/api/aggregator/cases", headers=bearer(token)).json():
            url = f"/api/aggregator/cases/{case['id']}"
            client.get(url, headers=bearer(token))
            client.get(f"{url}/evidence", headers=bearer(token))


def test_an_oversized_body_on_the_stream_logs_nothing_above_info(
    caplog: pytest.LogCaptureFixture,
) -> None:
    """The stream never reads a body, but it listens for the client leaving, which reads one."""
    app = create_app(Settings(stream_max_seconds=0.2), DemoStore())
    scope = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": "GET",
        "path": "/api/stream",
        "raw_path": b"/api/stream",
        "query_string": b"",
        "root_path": "",
        "scheme": "http",
        "server": ("testserver", 80),
        "client": ("testclient", 1),
        "headers": [(b"host", b"testserver"), (b"transfer-encoding", b"chunked")],
        "state": {},
    }
    chunks = [{"type": "http.request", "body": b"x" * 70_000, "more_body": True}]
    sent: list[Any] = []

    async def receive() -> Any:
        if chunks:
            return chunks.pop()
        await anyio.sleep_forever()

    async def send(message: Any) -> None:
        sent.append(message)

    with caplog.at_level(logging.DEBUG):
        anyio.run(app, scope, receive, send)

    assert sent[0]["status"] == 200
    assert [r.getMessage() for r in caplog.records if r.levelno > logging.INFO] == []


def test_l0_uses_a_model_only_when_a_key_is_set() -> None:
    from app.l0.llm import ChatCompletions
    from app.main import l0_model

    assert l0_model(Settings()) is None
    assert isinstance(l0_model(Settings(l0_api_key="sk-test")), ChatCompletions)


def test_every_configured_origin_gets_the_cors_header() -> None:
    settings = Settings(frontend_origin="http://localhost:3700,http://127.0.0.1:3700")
    client = TestClient(create_app(settings=settings, store=DemoStore()))

    for origin in ("http://localhost:3700", "http://127.0.0.1:3700"):
        response = client.get("/api/health", headers={"Origin": origin})
        assert response.headers["access-control-allow-origin"] == origin


def test_the_customer_l0_model_runs_on_a_call_budget() -> None:
    from app.l0.llm import CallBudget

    keyed = create_app(settings=Settings(l0_api_key="sk-test"), store=DemoStore())
    unkeyed = create_app(settings=Settings(), store=DemoStore())

    assert isinstance(keyed.state.l0, CallBudget)
    assert unkeyed.state.l0 is None
