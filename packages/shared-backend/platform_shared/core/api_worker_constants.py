"""How many processes serve each app's API."""
from __future__ import annotations

from typing import Final

# uvicorn ``--workers`` in every app's ``docker/backend.Dockerfile`` (and the
# scaffold's); ``test_conformance_runtime_limits`` holds them to it. In-process state is
# per worker: a ``RateLimiter`` budget of N lets a client through up to
# ``N * API_UVICORN_WORKERS`` times, so an in-process limit that must stay
# under a shared cap is sized against this.
API_UVICORN_WORKERS: Final = 2
