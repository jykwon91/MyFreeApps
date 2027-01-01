"""``python -m app.cli reset-ingestion-chapter <video id> [chapter start seconds]``."""
from __future__ import annotations

from app.db.session import AsyncSessionLocal
from app.services.ingestion import ingestion_ledger


async def run_reset_ingestion_chapter(video_id: str, start_seconds: int | None) -> int:
    """Give a video's abandoned chapter(s) a fresh attempt budget so the next sync retries them. Exit code.

    ``abandoned`` is terminal for a sync (a chapter that kept failing); once the cause is
    fixed this is how it is retried. Exit 1 when nothing was abandoned (a typo or already reset).
    """
    async with AsyncSessionLocal() as db:
        reset = await ingestion_ledger.reset_abandoned_chapters(db, video_id, start_seconds)
    print(f"Reset {reset} abandoned chapter(s) of {video_id}.")
    return 0 if reset else 1
