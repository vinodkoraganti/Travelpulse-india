"""Small timeout and retry helper for permitted collectors."""

from __future__ import annotations

import logging
from collections.abc import Callable
from typing import TypeVar

import requests

logger = logging.getLogger("travelpulse.collectors")
T = TypeVar("T")


def with_retries(action: Callable[[], T], attempts: int = 3) -> T:
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            return action()
        except requests.RequestException as exc:
            last_error = exc
            logger.warning("collector attempt %s/%s failed: %s", attempt, attempts, exc)
    assert last_error is not None
    raise last_error
