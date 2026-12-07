from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.main import create_app
from app.settings import Settings
from app.store import DemoStore

T0 = 1_760_000_000_000
NOVA = "nova-test-token"
RAWABI = "rawabi-test-token"


class FakeClock:
    def __init__(self, t: int = T0) -> None:
        self.t = t

    def __call__(self) -> int:
        return self.t

    def advance(self, ms: int) -> None:
        self.t += ms


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture
def store(clock: FakeClock) -> DemoStore:
    return DemoStore(now=clock)


@pytest.fixture
def client(store: DemoStore) -> Iterator[TestClient]:
    """No lifespan, so no ticker: tests advance time with `clock` and `store.tick()`."""
    settings = Settings(aggregator_tokens={NOVA: "nova", RAWABI: "rawabi"})
    yield TestClient(create_app(settings=settings, store=store))


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}
