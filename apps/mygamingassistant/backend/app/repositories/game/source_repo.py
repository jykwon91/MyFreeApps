"""Source repository — data access layer for the source table.

Sources represent YouTube playlists or channels that are periodically
synced to extract lineup videos.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.game.source import Source
from app.core.sync_counts import SyncCounts
from app.repositories.game.savepoint_commit import committed_savepoint


async def create_source(
    db: AsyncSession,
    *,
    kind: str,
    config_json: dict,
) -> Source:
    """Insert a new Source row and flush."""
    source = Source(kind=kind, config_json=config_json)
    db.add(source)
    await db.flush()
    await db.refresh(source)
    return source


async def upsert_source(
    db: AsyncSession,
    *,
    source_id: uuid.UUID,
    kind: str,
    config_json: dict,
    deleted_at: Optional[datetime] = None,
) -> Source:
    """Insert a source with an EXPLICIT id, or update an existing one. Flush-only.

    Used by the library importer to re-create the sources a published pack
    references, carrying their verbatim UUIDs so a lineup's ``source_id`` FK
    resolves with no slug indirection (sources are not fixtures → their PKs do
    not collide and are safe to import by id). Idempotent: re-running updates
    ``kind`` / ``config_json`` in place. Uses ``db.get`` (not ``get_source``)
    so a soft-deleted row is still located and refreshed rather than
    duplicated. A ``deleted_at`` from the pack deletes the row (keeping an
    earlier deletion's time); its absence never clears one, so an import can't
    bring back a source deleted here. The caller owns the transaction (no
    commit here).
    """
    existing = await db.get(Source, source_id)
    if existing is not None:
        existing.kind = kind
        existing.config_json = config_json
        if existing.deleted_at is None:
            existing.deleted_at = deleted_at
        await db.flush()
        return existing
    source = Source(id=source_id, kind=kind, config_json=config_json, deleted_at=deleted_at)
    db.add(source)
    await db.flush()
    return source


async def get_source(
    db: AsyncSession,
    source_id: uuid.UUID,
    *,
    include_deleted: bool = False,
) -> Source | None:
    """Return a single source by id, or None.

    Soft-deleted sources (deleted_at set) are hidden by default so they can't
    be fetched, synced, or shown in detail. soft_delete_source passes
    include_deleted=True so it can still locate the row to mark.
    """
    stmt = select(Source).where(Source.id == source_id)
    if not include_deleted:
        stmt = stmt.where(Source.deleted_at.is_(None))
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def get_active_id_by_url(db: AsyncSession, url: str) -> uuid.UUID | None:
    """Return the id of the live (not soft-deleted) source whose config_json url is *url*.

    The operator scripts that seed lineups find-or-create their video's source
    through this, so a deleted source is never reused (or refreshed) and a new
    one is created instead.
    """
    result = await db.execute(
        select(Source.id)
        .where(Source.config_json["url"].as_string() == url, Source.deleted_at.is_(None))
        .order_by(Source.created_at.desc())
        .limit(1)
    )
    return result.scalar_one_or_none()


async def list_sources(db: AsyncSession) -> list[Source]:
    """Return all non-deleted sources, newest first.

    The listing and the scheduler's sync-all both read this, so a deleted
    source is never shown or synced.
    """
    result = await db.execute(
        select(Source)
        .where(Source.deleted_at.is_(None))
        .order_by(Source.created_at.desc())
    )
    return list(result.scalars().all())


async def soft_delete_source(
    db: AsyncSession,
    source_id: uuid.UUID,
) -> Source | None:
    """Mark a source as deleted (sets deleted_at). Flush-only.

    We never hard-delete sources because their orphaned lineups still
    reference source_id via SET NULL FK. This prevents FK errors on lineups
    that were already accepted before the source was removed. Re-deleting
    keeps the first deletion time.
    """
    source = await get_source(db, source_id, include_deleted=True)
    if source is None:
        return None
    if source.deleted_at is None:
        source.deleted_at = datetime.now(timezone.utc)
        await db.flush()
    return source


async def replace_source_hints(
    db: AsyncSession,
    source: Source,
    *,
    hints: dict,
) -> Source:
    """Replace the classification-scope keys (game_hint/map_hint) in config_json.

    REPLACE semantics: the two scope keys are dropped and re-set from *hints*
    (``{}`` clears the scope; ``{"game_hint": ...}`` or ``{"map_hint": ...,
    "game_hint": ...}`` set it). Other config_json keys (url, last_sync_stats,
    …) are preserved. Reassigns a NEW dict so SQLAlchemy detects the change on
    the JSON column, mirroring update_sync_stats.
    The caller (source_service.update_hints) owns the commit via unit_of_work.
    """
    config = dict(source.config_json or {})
    config.pop("game_hint", None)
    config.pop("map_hint", None)
    config.update(hints)
    source.config_json = config
    await db.flush()
    return source


async def update_sync_stats(
    db: AsyncSession,
    source: Source,
    *,
    counts: SyncCounts,
    succeeded: bool,
    now: Optional[datetime] = None,
    errors: Optional[list[str]] = None,
) -> Source:
    """Record sync results on the source row.

    ``last_synced_at`` moves only for a sync that succeeded, so a failed run
    never reads as a recent sync; ``last_sync_stats`` (with its ``synced_at``,
    the run's time) holds the latest run either way. ``errors`` (the failure
    reasons) is stored only when non-empty.
    """
    ran_at = now or datetime.now(timezone.utc)
    if succeeded:
        source.last_synced_at = ran_at
    config = dict(source.config_json)
    config["last_sync_stats"] = {**counts.as_dict(), "synced_at": ran_at.isoformat()}
    if errors:
        config["last_sync_stats"]["errors"] = errors
    source.config_json = config
    await db.flush()
    return source


async def record_sync_stats(
    db: AsyncSession,
    source: Source,
    *,
    counts: SyncCounts,
    succeeded: bool,
    now: Optional[datetime] = None,
    errors: Optional[list[str]] = None,
) -> Source:
    """Write sync stats onto the source row and commit atomically.

    Single transaction-owning entrypoint for the ingestion orchestrator
    (which runs its own background session). Mirrors ``lineup_repo``'s
    commit-owning mutators per PR #687: the flush + commit + rollback all
    live here so neither a flush failure nor a commit failure can leave the
    session with a half-applied ``config_json``. On any failure the
    transaction is rolled back and the error re-raised so the caller's
    structured-logging seam can record it (with exc_info).
    """
    async with committed_savepoint(db, source):
        await update_sync_stats(db, source, counts=counts, succeeded=succeeded, now=now, errors=errors)
    return source
