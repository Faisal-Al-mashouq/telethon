import pytest

from app.sentinel.engine import SentinelEngine
from app.sentinel.generator import SEED, Population, build_population, make_event
from app.sentinel.journeys import Journey, journey_from_template
from app.sentinel.models import EventType, SentinelEvent

T0 = 1_765_267_200_000  # the epoch the DESIGN examples use


class FakeClock:
    def __init__(self, t: int = T0) -> None:
        self.t = t

    def __call__(self) -> int:
        return self.t

    def advance(self, ms: int) -> int:
        self.t += ms
        return self.t


@pytest.fixture
def clock() -> FakeClock:
    return FakeClock()


@pytest.fixture(scope="session")
def pop() -> Population:
    return build_population(SEED)


@pytest.fixture
def engine(clock: FakeClock) -> SentinelEngine:
    """A fresh engine, reset at T0 with the seeded population and no background feed."""
    eng = SentinelEngine(background=False)
    eng.reset(clock())
    return eng


@pytest.fixture
def journey(pop: Population) -> Journey:
    return journey_from_template(pop.subscriber(pop.sets["background"][0]), T0)


def ev(
    kind: EventType,
    ts: int,
    journey: Journey | None = None,
    event_id: str | None = None,
    order_id: str | None = None,
    **payload: str | int | float | bool,
) -> SentinelEvent:
    """A test event for this journey's subscriber, carrying its cohort attributes."""
    event = make_event(event_id or f"t-{kind}-{ts}", ts, kind, None, order_id, **payload)
    if journey is not None:
        event.subscriber_id = journey.subscriber_id
        event.msisdn_masked = journey.msisdn_masked
        event.aggregator_id = journey.aggregator_id
        event.device_model = journey.cohort.device_model
        event.firmware = journey.cohort.firmware
        event.esim_vendor = journey.cohort.esim_vendor
        event.plan_family = journey.cohort.plan_family
        event.apn_profile = journey.cohort.apn_profile
        event.cell_id = journey.cell_id
        event.payment_route = journey.payment_route
    return event


def tick_until(engine: SentinelEngine, clock: FakeClock, ms: int, step: int = 500) -> None:
    end = clock() + ms
    while clock() < end:
        engine.tick(clock.advance(step))
