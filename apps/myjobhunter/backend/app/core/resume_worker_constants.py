"""Liveness tunables for the resume worker (``app/workers/resume_parser_worker.py``).

``HEARTBEAT_PATH`` and ``HEARTBEAT_MAX_AGE_SECONDS`` are repeated in the worker's
``healthcheck`` in ``app.yaml`` (the container runs a shell age check on the
file); ``tests/test_worker_healthcheck_wiring.py`` keeps the two equal.
"""
from pathlib import Path
from typing import Final

# A parse or refinement prepare waits out Anthropic rate limits with no time
# cap (WORKER_CLAUDE_RETRY), so the heartbeat is not tied to finished steps:
# a background task touches it this often for as long as the process and its
# event loop are alive. It reports liveness only; a failed step goes to the
# logs and Sentry.
HEARTBEAT_INTERVAL_SECONDS: Final = 30

# Stale after this long means the worker is dead or its event loop has been
# blocked for minutes, never that it is idle or mid-step. Six missed beats, so
# a briefly blocking call (text extraction from a large PDF) can't flap it.
HEARTBEAT_MAX_AGE_SECONDS: Final = HEARTBEAT_INTERVAL_SECONDS * 6

HEARTBEAT_PATH: Final = Path("/tmp/mjh-resume-worker-heartbeat")
