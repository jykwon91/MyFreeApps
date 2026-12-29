"""Record what one request does inside an app: limiter charges, database access, the endpoint.

``ProbeRecorder.recording()`` patches three things for its duration:

- ``RateLimiter.try_acquire`` (every charge goes through it, ``check`` included),
  noting the limiter, the key and whether it let the attempt in;
- the engine's ``do_connect`` and ``before_cursor_execute`` events and the pool's ``checkout``, noting that the
  database was reached (opening a session alone does nothing: it connects on first use);
- unless ``run_endpoint=True``, FastAPI's ``run_endpoint_function`` so the endpoint
  itself never runs: the probe notes it was reached and answers 200. Whatever
  runs before the endpoint (dependencies, the limit) runs for real.
"""
from __future__ import annotations

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from unittest.mock import patch

import fastapi.routing as fastapi_routing
from fastapi import Response
from sqlalchemy import event
from sqlalchemy.engine import Engine
from sqlalchemy.pool import Pool

from platform_shared.core.rate_limiter import RateLimiter
from platform_shared.testing.probe_charge import ProbeCharge
from platform_shared.testing.probe_milestone import ProbeMilestone

TryAcquire = Callable[[RateLimiter, str], bool]
ENDPOINT_REACHED_HEADER = "x-probe-endpoint-reached"


class ProbeRecorder:
    def __init__(self, *, run_endpoint: bool) -> None:
        self.events: list[ProbeCharge | ProbeMilestone] = []
        self.original_try_acquire: TryAcquire = RateLimiter.try_acquire
        self._run_endpoint = run_endpoint

    def charges(self) -> list[ProbeCharge]:
        return [event for event in self.events if isinstance(event, ProbeCharge)]

    def index_of(self, event: ProbeCharge | ProbeMilestone) -> int | None:
        return next((index for index, seen in enumerate(self.events) if seen is event or seen == event), None)

    @contextmanager
    def recording(self) -> Iterator[None]:
        original_try_acquire = self.original_try_acquire

        def try_acquire(limiter: RateLimiter, key: str) -> bool:
            accepted = original_try_acquire(limiter, key)
            self.events.append(ProbeCharge(limiter, key, accepted))
            return accepted

        def database_reached(*_unused: object, **_ignored: object) -> None:
            self.events.append(ProbeMilestone.DATABASE_ACCESS)

        async def endpoint(**_unused: object) -> Response:
            self.events.append(ProbeMilestone.ENDPOINT)
            return Response(status_code=200, headers={ENDPOINT_REACHED_HEADER: "1"})

        event.listen(Engine, "do_connect", database_reached)
        event.listen(Engine, "before_cursor_execute", database_reached)
        event.listen(Pool, "checkout", database_reached)
        try:
            with patch.object(RateLimiter, "try_acquire", try_acquire):
                if self._run_endpoint:
                    yield
                else:
                    with patch.object(fastapi_routing, "run_endpoint_function", endpoint):
                        yield
        finally:
            event.remove(Engine, "do_connect", database_reached)
            event.remove(Engine, "before_cursor_execute", database_reached)
            event.remove(Pool, "checkout", database_reached)
