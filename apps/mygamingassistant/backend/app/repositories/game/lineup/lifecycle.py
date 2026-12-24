"""Lineup lifecycle — create, read, update, hide, accept + classifier writeback.

Covers the core CRUD shape of a lineup plus the pending → accepted review
flow and the classifier-suggestions writeback that runs alongside it.
The pane-specific writers (clip, landing, micro, technique, screenshot)
live in their own sibling modules — see this package's ``__init__``.
"""
from __future__ import annotations

import uuid
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.game.lineup import Lineup
from app.models.game.utility_type import UtilityType
from app.repositories.game.lineup.filters import LineupFilters, _apply_filters


async def _refresh_set_relations(db: AsyncSession, lineup: Lineup) -> None:
    """Refresh the FK relationship attrs that have a non-null value.

    Ingestion-path rows have null classification FKs until the classifier
    runs (PR 5), so refreshing an unset relationship would be wasted work
    (and ``selectinload`` already populated the loaded ones). Called while
    the row is still attached and before commit; with
    ``expire_on_commit=False`` the refreshed attributes stay populated for
    the post-commit serialization in the service layer.
    """
    attrs_to_refresh = [
        attr
        for attr, fk_field in [
            ("target_zone", "target_zone_id"),
            ("stand_zone", "stand_zone_id"),
            ("utility_type", "utility_type_id"),
        ]
        if getattr(lineup, fk_field) is not None
    ]
    if attrs_to_refresh:
        await db.refresh(lineup, attribute_names=attrs_to_refresh)


async def create_lineup(db: AsyncSession, data: dict) -> Lineup:
    """Insert a new lineup row, commit, and return the refreshed instance.

    Transaction ownership lives here in the repository layer (not the route
    or service): ``platform_shared.db.session.get_db`` does NOT auto-commit,
    so a flush-only write is rolled back when the request session closes.
    Routes/services delegating here must NOT also commit. On failure the
    transaction is rolled back and the error re-raised so the caller can
    surface it (constraint violations become a 4xx/5xx, never a silent loss).

    Relationship attributes are only refreshed when the corresponding FK is
    set — ingestion-path rows have null FKs until the classifier runs (PR 5).
    """
    try:
        lineup = await add_lineup(db, data)
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    return lineup


async def add_lineup(db: AsyncSession, data: dict) -> Lineup:
    """Add and flush a new lineup row, refreshing its set relations; the caller commits."""
    lineup = Lineup(**data)
    db.add(lineup)
    await db.flush()
    await _refresh_set_relations(db, lineup)
    return lineup


async def upsert_imported_lineup(
    db: AsyncSession,
    *,
    lineup_id: uuid.UUID,
    fields: dict,
) -> Lineup:
    """Insert (with an EXPLICIT id) or update an accepted lineup from a pack.

    The library importer (``app.services.game.lineup_importer``) calls this
    once per pack lineup. ``fields`` carries the resolved prod-side FK UUIDs
    plus the public scalar columns and must NOT include ``status`` — it is
    forced to 'accepted' (only accepted lineups are ever exported, and the
    importer publishes a serve-ready library).

    Idempotent by verbatim id: re-importing the same pack updates the existing
    row in place (never duplicates), so a re-run after a clip re-publish or a
    pack refresh converges. Flush-only — unlike ``create_lineup`` this does
    NOT commit, because the importer owns a single ``unit_of_work`` so the
    whole pack imports atomically (a mid-import failure rolls the entire
    library back rather than leaving prod half-populated).
    """
    existing = await db.get(Lineup, lineup_id)
    if existing is not None:
        for key, value in fields.items():
            setattr(existing, key, value)
        existing.status = "accepted"
        await db.flush()
        return existing
    lineup = Lineup(id=lineup_id, status="accepted", **fields)
    db.add(lineup)
    await db.flush()
    return lineup


async def retract_lineups_absent_from_pack(
    db: AsyncSession,
    *,
    keep_ids: set[uuid.UUID],
) -> int:
    """Hide every currently-accepted lineup whose id is NOT in *keep_ids*.

    The counterpart to :func:`upsert_imported_lineup`. Import was upsert-only,
    so it could publish and revise but never RETRACT: once a lineup shipped, it
    stayed live in prod forever. Hiding a lineup locally removes it from the
    next pack (the exporter only emits ``status == 'accepted'``), which meant
    the row simply stopped being updated rather than coming down — prod drifted
    permanently one row ahead of the library the pack describes.

    The pack is a COMPLETE snapshot of the public library, not a delta, so
    "absent from the pack" is the authoritative signal for "no longer public".
    That covers a lineup hidden locally AND one deleted outright, which an
    explicit retraction list exported from surviving rows could never do.

    Hidden, not deleted: the public API already 404s hidden rows and the list
    endpoint excludes them, so the visible effect is identical — but the row,
    its anchors and its media links survive, and re-accepting locally restores
    it on the next import (``upsert_imported_lineup`` forces 'accepted' back).
    Deleting would make a retraction irreversible and orphan the R2 objects.

    Only ``accepted`` rows are touched, so re-running is a no-op and rows the
    operator parked in other states are left alone. Flush-only — the importer
    owns the single ``unit_of_work`` covering the whole pack.

    Returns the number of rows retracted.
    """
    stmt = select(Lineup).where(Lineup.status == "accepted")
    if keep_ids:
        stmt = stmt.where(Lineup.id.notin_(keep_ids))
    stale = (await db.execute(stmt)).scalars().all()
    for lineup in stale:
        lineup.status = "hidden"
    await db.flush()
    return len(stale)


async def list_lineups(
    db: AsyncSession,
    filters: LineupFilters,
) -> list[Lineup]:
    """Return lineups matching *filters*, eager-loading FK relations."""
    stmt = (
        select(Lineup)
        .options(
            selectinload(Lineup.target_zone),
            selectinload(Lineup.stand_zone),
            selectinload(Lineup.utility_type).selectinload(UtilityType.agent),
        )
        .order_by(Lineup.created_at.desc())
    )
    stmt = _apply_filters(stmt, filters)
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def get_lineup(
    db: AsyncSession,
    lineup_id: uuid.UUID,
) -> Lineup | None:
    """Return a single lineup by id, or None."""
    stmt = (
        select(Lineup)
        .where(Lineup.id == lineup_id)
        .options(
            selectinload(Lineup.target_zone),
            selectinload(Lineup.stand_zone),
            selectinload(Lineup.utility_type).selectinload(UtilityType.agent),
        )
    )
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def update_lineup(
    db: AsyncSession,
    lineup: Lineup,
    patch: dict,
) -> Lineup:
    """Apply *patch* fields to *lineup*, commit, and return it.

    This is the fix for the silent data-loss bug: ``PATCH /api/lineups/{id}``
    previously returned 200 (the in-session ORM object reflected the change)
    but the UPDATE was rolled back when ``get_db`` closed the session because
    nothing committed. Transaction ownership now lives here in the repo.
    """
    for key, value in patch.items():
        setattr(lineup, key, value)
    try:
        await db.flush()
        await _refresh_set_relations(db, lineup)
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    return lineup


async def hide_lineup(db: AsyncSession, lineup: Lineup) -> Lineup:
    """Soft-delete: set status='hidden' and commit."""
    lineup.status = "hidden"
    try:
        await db.flush()
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    return lineup


async def get_ingested_video_ids(
    db: AsyncSession,
    video_ids: list[str],
) -> set[str]:
    """Return the subset of video_ids that already have lineup rows.

    ``ingestion_ledger.videos_to_skip`` uses it to leave alone videos whose
    lineups were made outside the source sync.
    Returns an empty set when video_ids is empty.
    """
    if not video_ids:
        return set()
    stmt = select(Lineup.youtube_video_id).where(
        Lineup.youtube_video_id.in_(video_ids),
    )
    result = await db.execute(stmt)
    return {row for (row,) in result.all() if row is not None}


async def list_pending_lineups(
    db: AsyncSession,
    *,
    limit: int = 50,
    offset: int = 0,
    source_id: Optional[uuid.UUID] = None,
    confidence_max: Optional[float] = None,
    game_id: Optional[uuid.UUID] = None,
) -> tuple[list[Lineup], int]:
    """Return pending_review lineups with pagination.

    Returns (items, total_count).
    Sorted newest first so freshly ingested lineups appear at top.
    """
    base_stmt = (
        select(Lineup)
        .where(Lineup.status == "pending_review")
        .options(
            selectinload(Lineup.target_zone),
            selectinload(Lineup.stand_zone),
            selectinload(Lineup.utility_type).selectinload(UtilityType.agent),
        )
    )
    if source_id is not None:
        base_stmt = base_stmt.where(Lineup.source_id == source_id)
    if game_id is not None:
        base_stmt = base_stmt.where(
            (Lineup.game_id == game_id) | (Lineup.suggested_game_id == game_id)
        )
    if confidence_max is not None:
        # "low confidence" filter — show lineups where confidence is null (not yet classified)
        # OR below the threshold.
        base_stmt = base_stmt.where(
            (Lineup.classification_confidence.is_(None))
            | (Lineup.classification_confidence <= confidence_max)
        )

    count_stmt = select(func.count()).select_from(base_stmt.subquery())
    total: int = (await db.execute(count_stmt)).scalar_one()

    items_stmt = base_stmt.order_by(Lineup.created_at.desc()).limit(limit).offset(offset)
    result = await db.execute(items_stmt)
    return list(result.scalars().all()), total


async def accept_lineup(
    db: AsyncSession,
    lineup: Lineup,
    overrides: dict,
) -> Lineup:
    """Transition lineup to 'accepted', applying any overrides.

    The overrides dict should contain only fields explicitly provided by the
    caller. The caller is responsible for verifying all required classification
    fields are non-null before calling this.
    """
    for key, value in overrides.items():
        if value is not None:
            setattr(lineup, key, value)
    lineup.status = "accepted"
    try:
        await db.flush()
        await _refresh_set_relations(db, lineup)
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    return lineup


async def write_classifier_suggestions(
    db: AsyncSession,
    lineup: Lineup,
    suggestions: dict,
) -> None:
    """Write classifier suggestion fields to a lineup row and flush.

    Only sets fields that are present in *suggestions*. Does not change
    lineup.status — the row stays in pending_review until the user accepts.
    """
    for field_name, value in suggestions.items():
        if hasattr(lineup, field_name):
            setattr(lineup, field_name, value)
    await db.flush()


async def commit_classifier_run(db: AsyncSession) -> None:
    """Commit the classifier's flushed suggestion writes for the single-lineup
    reclassify path.

    ``classifier_service.classify_lineup`` writes suggested_* fields and
    flushes but, per its documented contract, leaves the commit to the
    caller (the ingestion orchestrator batches many classify runs into one
    commit; the interactive ``POST /api/lineups/{id}/classify`` route needs
    exactly one). Transaction ownership for that interactive path lives here
    in the repo layer — the route must NOT commit. On failure the
    transaction is rolled back and the error re-raised.
    """
    try:
        await db.commit()
    except Exception:
        await db.rollback()
        raise
