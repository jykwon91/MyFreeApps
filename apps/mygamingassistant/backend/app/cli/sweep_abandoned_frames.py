"""``python -m app.cli sweep-abandoned-frames [--delete]``."""
from __future__ import annotations

from app.core.storage import get_storage
from app.db.session import AsyncSessionLocal
from app.services.ingestion import abandoned_frame_sweep


async def run_sweep_abandoned_frames(*, delete: bool) -> int:
    """List the leftover storage objects of abandoned chapters; with ``--delete`` remove them. Exit code.

    Without ``--delete`` it only prints the keys. Deleting is permanent, and it goes to the bucket
    this environment's MINIO_* settings name, so run it where those point at the bucket you mean.
    Exit 1 when a delete failed (re-running retries those).
    """
    async with AsyncSessionLocal() as db:
        result = await abandoned_frame_sweep.sweep_abandoned_frames(db, get_storage(), delete=delete)
    for key in result.keys:
        print(f"  {'deleted' if delete else 'would delete'} {key}")
    for key in result.failed:
        print(f"  FAILED {key}")
    print(result.summary())
    return 1 if result.failed else 0
