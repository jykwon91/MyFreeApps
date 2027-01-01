"""Delete the ``pending/`` objects an abandoned chapter left in object storage.

A chapter is abandoned after it has used every attempt, and an attempt may have uploaded its
frames (and clips, posters) before it failed. Nothing refers to them, and nothing retries the
chapter, so they stay forever. Every one of them is under ``pending/{video id}/{chapter start}-``
(``pending_*_key`` in the ingestion services), which is how they are found.

Deleting from storage cannot be undone, so the sweep reports by default and deletes only with
``delete=True``. It never touches a chapter some lineup names, one still within
``ABANDONED_SWEEP_IDLE`` of its last write, or a key outside the chapter's own prefix
(``9-`` never matches ``90-``).
"""
from __future__ import annotations

from collections.abc import Callable

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ingestion_ledger_constants import ABANDONED_SWEEP_IDLE
from app.core.storage import StorageClient
from app.repositories.game import ingestion_ledger_repo
from app.services.ingestion.frame_sweep_result import FrameSweepResult


def chapter_prefix(video_id: str, start_seconds: int) -> str:
    return f"pending/{video_id}/{start_seconds}-"


async def sweep_abandoned_frames(
    db: AsyncSession, storage: StorageClient, *, delete: bool, announce: Callable[[str], None]
) -> FrameSweepResult:
    """Find (and with ``delete`` remove) the leftover objects of every long-abandoned chapter.

    Every key is passed to ``announce`` after listing and before anything is deleted, so the caller
    has the full list even if a delete raises part way. The chapters' rows stay locked
    (``FOR UPDATE``) while the session stays open: a reset or a claim of one of them waits until
    the caller ends the session, so objects a re-ingest just wrote are never swept.

    Runs once from the command line, so the storage client's blocking calls are fine here.
    """
    result = FrameSweepResult(dry_run=not delete)
    chapters = await ingestion_ledger_repo.idle_abandoned_chapters(db, idle_for=ABANDONED_SWEEP_IDLE)
    result.chapters = len(chapters)
    for video_id, start in chapters:
        result.keys.extend(storage.list_keys(chapter_prefix(video_id, start)))
    for key in result.keys:
        announce(key)
    if delete and result.keys:
        result.failed = storage.delete_files(result.keys)
        result.deleted = len(result.keys) - len(result.failed)
    return result
