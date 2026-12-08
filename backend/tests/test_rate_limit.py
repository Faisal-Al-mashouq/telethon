import threading

from app.rate_limit import TokenBucket


class FakeClock:
    def __init__(self) -> None:
        self.t = 100.0

    def __call__(self) -> float:
        return self.t


def test_a_full_bucket_lets_a_burst_through_then_says_how_long_to_wait() -> None:
    clock = FakeClock()
    bucket = TokenBucket(capacity=3, per_minute=60, clock=clock)

    assert [bucket.take() for _ in range(3)] == [None, None, None]
    assert bucket.take() == 1.0


def test_it_refills_at_its_rate_and_never_past_its_capacity() -> None:
    clock = FakeClock()
    bucket = TokenBucket(capacity=2, per_minute=60, clock=clock)
    bucket.take()
    bucket.take()

    clock.t += 1
    assert bucket.take() is None
    assert bucket.take() == 1.0

    clock.t += 3600
    assert [bucket.take() for _ in range(3)] == [None, None, 1.0]


def test_a_costly_take_needs_that_many_tokens() -> None:
    clock = FakeClock()
    bucket = TokenBucket(capacity=10, per_minute=60, clock=clock)

    assert bucket.take(cost=8) is None
    assert bucket.take(cost=8) == 6.0
    # A refused take spends nothing.
    assert bucket.take(cost=2) is None


def test_a_take_costing_more_than_the_capacity_can_never_succeed() -> None:
    bucket = TokenBucket(capacity=4, per_minute=60, clock=FakeClock())

    assert bucket.take(cost=5) == float("inf")


def test_concurrent_takes_never_overspend() -> None:
    bucket = TokenBucket(capacity=50, per_minute=1, clock=FakeClock())
    granted: list[bool] = []
    lock = threading.Lock()

    def worker() -> None:
        for _ in range(20):
            ok = bucket.take() is None
            with lock:
                granted.append(ok)

    threads = [threading.Thread(target=worker) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()

    assert granted.count(True) == 50
