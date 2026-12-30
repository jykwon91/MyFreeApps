"""``python -m app.cli sweep-abandoned-frames [--delete]``."""
from __future__ import annotations

from app.core.storage import get_storage
from app.db.session import AsyncSessionLocal
from app.services.ingestion import abandoned_frame_sweep


async def run_sweep_abandoned_frames(*, delete: bool) -> int:
    """List the leftover storage objects of abandoned chapters; with ``--delete`` remove them. Exit code.

    Without ``--delete`` it prints ``would delete`` lines and nothing else happens. With it, each key
    is printed as ``deleting`` before any is deleted (so a crash part way leaves the list), then a
    ``FAILED`` line for each key storage refused, and exit 1 (re-running retries those). Deleting is
    permanent and goes to the bucket this environment's MINIO_* settings name.
    """
    verb = "deleting" if delete else "would delete"
    async with AsyncSessionLocal() as db:
        result = await abandoned_frame_sweep.sweep_abandoned_frames(
            db, get_storage(), delete=delete, announce=lambda key: print(f"  {verb} {key}", flush=True)
        )
    for key in result.failed:
        print(f"  FAILED {key}")
    print(result.summary())
    return 1 if result.failed else 0
