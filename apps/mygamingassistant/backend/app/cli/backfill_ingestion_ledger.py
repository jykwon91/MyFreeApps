"""``python -m app.cli backfill-ingestion-ledger [--dry-run]``."""
from __future__ import annotations

from app.db.session import AsyncSessionLocal
from app.services.ingestion import ingestion_ledger_backfill


async def run_backfill_ingestion_ledger(*, dry_run: bool) -> int:
    """Adopt the videos the sync half-ingested before the ledger existed (see ``ingestion_ledger_backfill``). Exit code.

    Re-runnable. ``--dry-run`` only reports, naming the videos. Each video is looked up on YouTube, so it needs the
    network. Run it on the authoring database only, never on one filled from the pack (see the service).
    """
    async with AsyncSessionLocal() as db:
        stats = await ingestion_ledger_backfill.backfill_ledger(db, dry_run=dry_run)
    print(("Dry run, nothing written: " if dry_run else "") + stats.summary())
    for video_id in stats.adopted:
        print(f"  {'would adopt' if dry_run else 'adopted'} {video_id}")
    for video_id, reason in stats.skipped.items():
        print(f"  left alone {video_id}: {reason}")
    return 0
