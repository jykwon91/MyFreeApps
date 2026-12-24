"""What ``ingestion_orchestrator.sync_source`` calls after each chapter and video."""
from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import TypeAlias

from app.services.ingestion.sync_stats import SyncStats

SyncProgressCallback: TypeAlias = Callable[[SyncStats], Awaitable[None]]


async def ignore_progress(_stats: SyncStats) -> None:
    """The default: nobody is following the sync."""
