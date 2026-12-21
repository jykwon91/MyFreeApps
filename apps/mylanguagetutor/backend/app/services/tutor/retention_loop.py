"""The scheduled transcript purge: runs once at boot, then every
``ltutor_retention_purge_interval_seconds`` for the life of the API process.

Started from the lifespan ``on_startup`` hook and stopped from ``on_shutdown``.
Several API workers each run it; the deletes are idempotent, so overlap is harmless.
"""
from __future__ import annotations

import asyncio
import logging

from app.core.config import settings
from app.services.tutor.retention_service import purge_expired_sessions

logger = logging.getLogger(__name__)

_task: asyncio.Task[None] | None = None


async def _run_forever() -> None:
    while True:
        try:
            await purge_expired_sessions()
        except Exception:
            # A database outage must not kill the loop: log it loudly and try again next interval.
            logger.exception("Transcript retention purge failed")
        await asyncio.sleep(settings.ltutor_retention_purge_interval_seconds)


def start_retention_loop() -> None:
    global _task
    if _task is None or _task.done():
        _task = asyncio.create_task(_run_forever(), name="tutor-transcript-retention")


async def stop_retention_loop() -> None:
    global _task
    task, _task = _task, None
    if task is None:
        return
    task.cancel()
    await asyncio.gather(task, return_exceptions=True)
