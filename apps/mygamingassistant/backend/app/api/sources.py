"""Source management API routes — operator only.

All source management is operator-only. Adding / inspecting / syncing
YouTube playlists or channels is an operational action that doesn't belong
in the public surface.

POST   /api/sources                              — add a YouTube playlist or channel
GET    /api/sources                              — list all sources (each with its newest sync job)
GET    /api/sources/{id}                         — source detail
DELETE /api/sources/{id}                         — soft-delete
POST   /api/sources/{id}/sync                    — queue a sync (202), or return the active one (200)
GET    /api/sources/{id}/sync-jobs/{job_id}      — a sync job's status, counts and failure reason
POST   /api/sources/{id}/sync-jobs/{job_id}/cancel — end a queued or running sync (409 if it already ended)

A sync runs as a BackgroundTask; its ``source_sync_job`` row records it
(``source_sync_job_service``). The scheduler's sync_all_sources uses the same jobs.

See ``apps/mygamingassistant/CLAUDE.md`` → Authentication Model.
"""
from __future__ import annotations

import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_active_user
from app.db.session import get_db
from app.schemas.game.source_schemas import (
    ReclassifySourceResult,
    SourceCreate,
    SourceRead,
    SourceUpdate,
)
from app.schemas.game.source_sync_job_read import SourceSyncJobRead
from app.services.game import lineup_service, source_service, source_sync_job_service
from app.services.game.source_sync_job_mapper import source_sync_job_to_read

# Sources are entirely operator-gated. The single auth router covers the
# whole module — there is no public surface for source management.
router = APIRouter(
    tags=["sources"],
    dependencies=[Depends(current_active_user)],
)


@router.post("/sources", response_model=SourceRead, status_code=201)
async def create_source(
    payload: SourceCreate,
) -> SourceRead:
    """Add a YouTube playlist or channel as an ingestion source.

    Persistence + commit are owned by the service (``unit_of_work``).
    """
    try:
        source = await source_service.create(payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return await source_service.to_read(source)


@router.get("/sources", response_model=list[SourceRead])
async def list_sources(
    db: AsyncSession = Depends(get_db),
) -> list[SourceRead]:
    """List all sources."""
    sources = await source_service.list_all(db)
    return await source_service.to_reads(sources)


@router.get("/sources/{source_id}", response_model=SourceRead)
async def get_source(
    source_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> SourceRead:
    """Get source detail."""
    source = await source_service.get(db, source_id)
    if source is None:
        raise HTTPException(status_code=404, detail="Source not found")
    return await source_service.to_read(source)


@router.patch("/sources/{source_id}", response_model=SourceRead)
async def update_source(
    source_id: uuid.UUID,
    payload: SourceUpdate,
) -> SourceRead:
    """Set/replace a source's classification scope (map_hint / game_hint).

    Lets the operator scope an EXISTING source after creation — the create-time
    hint is otherwise immutable. ``map_hint`` implies its game; both null clears
    the scope. Persistence + commit are owned by the service (``unit_of_work``);
    a bad slug surfaces as 422, an unknown source as 404.
    """
    try:
        source = await source_service.update_hints(source_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if source is None:
        raise HTTPException(status_code=404, detail="Source not found")
    return await source_service.to_read(source)


@router.delete("/sources/{source_id}", status_code=204)
async def delete_source(
    source_id: uuid.UUID,
) -> None:
    """Soft-delete a source.

    Lineups previously ingested from this source are NOT removed — they remain
    in the library with source_id set to NULL (SET NULL FK constraint). The
    commit boundary is owned by the service (``unit_of_work``).
    """
    source = await source_service.delete(source_id)
    if source is None:
        raise HTTPException(status_code=404, detail="Source not found")


@router.post(
    "/sources/{source_id}/sync",
    response_model=SourceSyncJobRead,
    status_code=202,
    responses={200: {"model": SourceSyncJobRead, "description": "A sync was already queued or running"}},
)
async def sync_source(
    source_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    response: Response,
) -> SourceSyncJobRead:
    """Queue a sync for a source and run it in the background.

    Idempotent while a sync is active: asking again returns the queued/running
    job with 200 instead of starting a second sync (202 = a new job).
    """
    started = await source_sync_job_service.start(source_id)
    if started is None:
        raise HTTPException(status_code=404, detail="Source not found")
    if started.created:
        background_tasks.add_task(source_sync_job_service.run, started.job.id, source_id)
    else:
        response.status_code = 200
    return source_sync_job_to_read(started.job)


@router.get("/sources/{source_id}/sync-jobs/{job_id}", response_model=SourceSyncJobRead)
async def get_sync_job(
    source_id: uuid.UUID,
    job_id: uuid.UUID,
) -> SourceSyncJobRead:
    """A sync job's status, timestamps, counts and failure reason."""
    job = await source_sync_job_service.get_job(source_id, job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Sync job not found")
    return source_sync_job_to_read(job)


@router.post(
    "/sources/{source_id}/sync-jobs/{job_id}/cancel",
    response_model=SourceSyncJobRead,
    responses={409: {"description": "The job is not queued or running"}},
)
async def cancel_sync_job(
    source_id: uuid.UUID,
    job_id: uuid.UUID,
) -> SourceSyncJobRead:
    """Cancel a queued or running sync: its job ends as failed ("cancelled") and the source can sync again.

    The running sync stops at its next progress point; a step blocked in a long download or merge finishes first.
    """
    if await source_sync_job_service.get_job(source_id, job_id) is None:
        raise HTTPException(status_code=404, detail="Sync job not found")
    job = await source_sync_job_service.cancel(source_id, job_id)
    if job is None:
        raise HTTPException(status_code=409, detail="The sync is not running")
    return source_sync_job_to_read(job)


@router.post("/sources/{source_id}/reclassify", response_model=ReclassifySourceResult)
async def reclassify_source(
    source_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> ReclassifySourceResult:
    """Re-run the classifier over a source's pending_review lineups.

    Use after setting a source's map scope to correct a review backlog that was
    ingested before the scope existed — each pending lineup is re-classified
    with the source's ``map_hint`` hard-locked (the bulk counterpart to the
    per-lineup ``POST /api/lineups/{id}/classify``). The commit is owned by the
    service/repo layer; the route performs no DB transaction call. Returns the
    per-run counts (total matched, reclassified, failed).
    """
    source = await source_service.get(db, source_id)
    if source is None:
        raise HTTPException(status_code=404, detail="Source not found")
    result = await lineup_service.reclassify_source_pending(db, source_id)
    return ReclassifySourceResult(
        total=result.total,
        reclassified=result.reclassified,
        failed=result.failed,
    )
