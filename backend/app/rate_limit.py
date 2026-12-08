"""A token bucket for the routes anyone can reach without signing in.

`CallBudget` keeps customers from draining the model's quota; this keeps them from flooding the
demo through the customer's own commands. It is global, not per visitor: the demo has one shared
chat, and a flood from many addresses must be bounded all the same.
"""

import threading
import time
from collections.abc import Callable


class TokenBucket:
    """Holds at most `capacity` tokens and refills at `per_minute` tokens a minute. Thread-safe:
    the customer's routes run in FastAPI's threadpool."""

    def __init__(
        self,
        capacity: int,
        per_minute: float,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._capacity = float(capacity)
        self._per_second = per_minute / 60
        self._clock = clock
        self._tokens = float(capacity)
        self._at = clock()
        self._lock = threading.Lock()

    def take(self, cost: int = 1) -> float | None:
        """Spends `cost` tokens and returns None, or spends nothing and returns the seconds until
        there will be enough (infinity if `cost` is more than the bucket can ever hold)."""
        if cost > self._capacity:
            return float("inf")
        with self._lock:
            now = self._clock()
            self._tokens = min(self._capacity, self._tokens + (now - self._at) * self._per_second)
            self._at = now
            if self._tokens >= cost:
                self._tokens -= cost
                return None
            return (cost - self._tokens) / self._per_second
