"""The per-network budget on ``GET /health``, which opens a database session for ``SELECT 1``.

Caddy forwards every ``/api/*`` path, so ``/api/health`` is public and a flood of it
would tie up the connection pool. The budget is generous (the deploy polls it, and
Playwright's web server waits on it); the container's own healthcheck calls it from
loopback, a key of its own that outside traffic never spends.
"""
from typing import Final

HEALTH_CHECKS_PER_NETWORK: Final = 600
HEALTH_CHECK_WINDOW_SECONDS: Final = 60
