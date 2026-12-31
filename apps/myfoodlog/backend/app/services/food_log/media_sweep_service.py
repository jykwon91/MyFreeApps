"""The nightly sweep of photo rows and objects that never became a finished photo.

Two kinds of leftovers, both from a crash or a failed upload between the steps in ``media_service``:
a ``pending`` row older than ``PENDING_MEDIA_MAX_AGE_HOURS`` (its objects, if any, are removed with it), and an
object under the photo prefix that no row names. Safe to run from every API worker at once: removing what is
already gone is a no-op. Logs counts and keys only.
"""
import asyncio
import logging
from datetime import datetime, timedelta, timezone

from platform_shared.core.storage import StorageClient
from platform_shared.services.storage.stored_object_cleanup import delete_stored_files

from app.core.food_log_constants import (
    MEDIA_STORAGE_PREFIX,
    MEDIA_SWEEP_INTERVAL_SECONDS,
    PENDING_MEDIA_MAX_AGE_HOURS,
    SWEEP_KEY_LOOKUP_BATCH,
)
from app.core.media_sweep_result import MediaSweepResult
from app.core.storage import get_storage
from app.db.session import unit_of_work
from app.repositories.food_log import media_repository

logger = logging.getLogger(__name__)

async def _sweep_stale_rows(storage: StorageClient, now: datetime) -> int:
    cutoff = now - timedelta(hours=PENDING_MEDIA_MAX_AGE_HOURS)
    async with unit_of_work() as db:
        stale = await media_repository.list_stale_pending(db, cutoff)
        keys = [key for row in stale for key in (row.storage_key, row.thumb_key)]
        await media_repository.delete_by_ids(db, [row.id for row in stale])
    await delete_stored_files(storage, keys)
    return len(stale)


async def _sweep_orphan_objects(storage: StorageClient) -> int:
    listed = await asyncio.to_thread(storage.list_keys, f"{MEDIA_STORAGE_PREFIX}/")
    orphans: list[str] = []
    async with unit_of_work() as db:
        for start in range(0, len(listed), SWEEP_KEY_LOOKUP_BATCH):
            batch = listed[start : start + SWEEP_KEY_LOOKUP_BATCH]
            known = await media_repository.known_keys(db, batch)
            orphans.extend(key for key in batch if key not in known)
    await delete_stored_files(storage, orphans)
    return len(orphans)


async def sweep_once(storage: StorageClient | None = None, now: datetime | None = None) -> MediaSweepResult:
    """Remove the stale pending rows, then the objects no row names."""
    storage = storage or get_storage()
    result = MediaSweepResult(
        stale_rows=await _sweep_stale_rows(storage, now or datetime.now(timezone.utc)),
        orphan_objects=await _sweep_orphan_objects(storage),
    )
    logger.info("media sweep: stale_rows=%d orphan_objects=%d", result.stale_rows, result.orphan_objects)
    return result


async def run_forever(interval_seconds: float = MEDIA_SWEEP_INTERVAL_SECONDS) -> None:
    """Sweep, then wait a day, until cancelled. A failed sweep is logged and tried again at the next interval."""
    while True:
        try:
            await sweep_once()
        except Exception:
            logger.exception("media sweep failed")
        await asyncio.sleep(interval_seconds)


_sweep_task: asyncio.Task[None] | None = None


def start_background_sweep() -> None:
    """Start the daily sweep in this process (each API worker runs one; they don't conflict)."""
    global _sweep_task
    if _sweep_task is None or _sweep_task.done():
        _sweep_task = asyncio.create_task(run_forever(), name="media-sweep")


async def stop_background_sweep() -> None:
    global _sweep_task
    task, _sweep_task = _sweep_task, None
    if task is None:
        return
    task.cancel()
    await asyncio.gather(task, return_exceptions=True)
