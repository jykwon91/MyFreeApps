"""Per-pane lineup asset routes (operator only).

Split out of ``lineups.py`` to keep both modules under the file-size guard.
Every route is mounted under ``/api/lineups/{lineup_id}/panes/{pane}/...``:

    POST /lineups/{id}/panes/{pane}/upload-url    — presigned PUT for a local render
    POST /lineups/{id}/panes/{pane}/confirm       — record the uploaded object
    POST /lineups/{id}/panes/{pane}/trim          — re-cut THROW / LANDING clip
    POST /lineups/{id}/panes/{pane}/widen-source  — re-cut a wider trim source
    POST /lineups/{id}/panes/{pane}/shift-window  — re-cut the STAND / AIM micro-clip

Auth is enforced at the router level (operator only), like ``lineups.auth_router``.
See ``apps/mygamingassistant/CLAUDE.md`` → Authentication Model.
"""
from __future__ import annotations

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import current_active_user
from app.db.session import get_db
from app.repositories.game.lineup_repo import get_lineup as get_lineup_orm
from app.schemas.game.lineup_schemas import LineupRead
from app.schemas.game.pane_shift_window_schemas import PaneShiftWindowRequest
from app.schemas.game.pane_trim_schemas import PaneTrimRequest
from app.schemas.game.pane_upload_schemas import (
    Pane,
    PaneConfirmRequest,
    PaneUploadUrlRequest,
    PaneUploadUrlResponse,
)
from app.services.game import (
    pane_shift_window_service,
    pane_trim_service,
    pane_upload_service,
    pane_widen_source_service,
)

router = APIRouter(
    tags=["lineups"],
    dependencies=[Depends(current_active_user)],
)


# ---------------------------------------------------------------------------
# Per-pane local-upload Replace flow (PR1)
#
# Two endpoints per (lineup, pane) — request-url then confirm — mirroring the
# existing /api/lineups/upload-url + POST /api/lineups manual-upload split.
# The operator renders the artifact locally (ffmpeg/DaVinci/etc) and uploads
# the bytes directly to MinIO via the presigned PUT; the confirm endpoint
# then writes the resulting key onto the matching lineup column.
#
# Auth is inherited from the router (operator only). See
# pane_upload_service for the validation + key-naming logic.
# ---------------------------------------------------------------------------


@router.post(
    "/lineups/{lineup_id}/panes/{pane}/upload-url",
    response_model=PaneUploadUrlResponse,
)
async def request_pane_upload_url(
    lineup_id: uuid.UUID,
    pane: Pane,
    body: PaneUploadUrlRequest,
) -> PaneUploadUrlResponse:
    """Return a presigned PUT URL the browser uploads directly to MinIO.

    No DB read or write — we deliberately don't pre-check the lineup exists
    here. The check is at confirm time, where it matters. A signed URL
    pointing at a non-existent lineup is harmless — the object just lands
    under an unused ``edits/<lineup_id>/`` prefix and is never referenced.
    """
    return pane_upload_service.request_upload_url(lineup_id, pane, body)


@router.post(
    "/lineups/{lineup_id}/panes/{pane}/confirm",
    response_model=LineupRead,
)
async def confirm_pane_upload(
    lineup_id: uuid.UUID,
    pane: Pane,
    body: PaneConfirmRequest,
    db: AsyncSession = Depends(get_db),
) -> LineupRead:
    """Record a completed upload as the new canonical asset for the pane.

    Fetches the lineup (404 if missing), then delegates to the pane-upload
    service which validates the object actually exists at the declared key
    and routes through the matching repo setter (one-column commit owned by
    the repo per PR #687/#695).
    """
    lineup = await get_lineup_orm(db, lineup_id)
    if lineup is None:
        raise HTTPException(status_code=404, detail="Lineup not found")
    return await pane_upload_service.confirm_upload(db, lineup, pane, body)


# ---------------------------------------------------------------------------
# Per-pane clip-duration trim (PR2)
#
# Server-side ffmpeg re-encode of the existing clip on a THROW or LANDING
# pane. The operator drags a two-handle range slider in the browser and
# hits Apply; we cut the segment via the same ``cut_clip`` helper the
# ingestion pipeline uses and write the new key onto the matching column.
# See pane_trim_service for the download → cut → upload pipeline.
# ---------------------------------------------------------------------------


@router.post(
    "/lineups/{lineup_id}/panes/{pane}/trim",
    response_model=LineupRead,
)
async def trim_pane_clip(
    lineup_id: uuid.UUID,
    pane: Pane,
    body: PaneTrimRequest,
    db: AsyncSession = Depends(get_db),
) -> LineupRead:
    """Trim the existing clip on ``pane`` to the requested [start, end] window.

    Pane must be ``throw`` or ``landing`` — STAND/AIM 1s micro-clips don't
    merit a trim UX. 404 if the lineup is missing OR the pane has no clip
    to trim. 500 with structured ffmpeg context if the cut itself fails.
    """
    lineup = await get_lineup_orm(db, lineup_id)
    if lineup is None:
        raise HTTPException(status_code=404, detail="Lineup not found")
    return await pane_trim_service.trim_pane_clip(db, lineup, pane, body)


# ---------------------------------------------------------------------------
# Per-pane on-demand widen-source — one-row sibling of the bulk
# ``python -m app.cli widen-source`` backfill. The operator clicks "Widen
# source" in the trim editor and we re-fetch the YouTube video for THIS
# pane, cut a wider clip, and update ``*_url_original`` so the next trim
# can drag past the previous bounds. See pane_widen_source_service.
# ---------------------------------------------------------------------------


@router.post(
    "/lineups/{lineup_id}/panes/{pane}/widen-source",
    response_model=LineupRead,
)
async def widen_pane_source(
    lineup_id: uuid.UUID,
    pane: Pane,
    db: AsyncSession = Depends(get_db),
) -> LineupRead:
    """Re-cut a wider trim-editor source from the lineup's YouTube video.

    Pane must be ``throw`` or ``landing`` (same allow-list as ``trim``).
    Returns the admin-shape LineupRead so the frontend can rebind the
    slider to the (possibly wider) bounds without a separate fetch.

    Failure shapes:
      * 400 — pane outside the trimmable allow-list
      * 404 — lineup missing / no YouTube source / chapter shifted since ingest
      * 502 — yt-dlp metadata fetch or video download failed
      * 500 — ffmpeg cut, MinIO upload, or DB commit failed
    """
    lineup = await get_lineup_orm(db, lineup_id)
    if lineup is None:
        raise HTTPException(status_code=404, detail="Lineup not found")
    return await pane_widen_source_service.widen_pane_source(db, lineup, pane)


# ---------------------------------------------------------------------------
# Per-pane STAND/AIM shift-window — fixed-width sibling of /trim.
#
# Re-cuts the served 1s micro-clip at the operator's chosen offset inside
# the shared wider source ``clip_url_original``. The slider in the frontend
# is single-thumb (window width is fixed at 1s) so the operator just chooses
# where the window starts; the throw / landing trim endpoints handle the
# two-thumb range case for those panes. See pane_shift_window_service.
# ---------------------------------------------------------------------------


@router.post(
    "/lineups/{lineup_id}/panes/{pane}/shift-window",
    response_model=LineupRead,
)
async def shift_pane_window(
    lineup_id: uuid.UUID,
    pane: Pane,
    body: PaneShiftWindowRequest,
    db: AsyncSession = Depends(get_db),
) -> LineupRead:
    """Re-cut the STAND or AIM 1-second micro-clip at ``body.offset_s``.

    Pane must be ``stand`` or ``aim`` (THROW + LANDING use the variable-
    width ``/trim`` endpoint instead — see the comment on that handler).

    Failure shapes:
      * 400 — pane outside the shiftable allow-list, or offset_s pushes
              past the wider source's actual duration
      * 404 — lineup missing
      * 409 — no wider source for this chapter (``clip_url_original`` is
              null or equals ``clip_url``; widen-source the throw pane
              first to unlock shifting for all four panes)
      * 502 — MinIO download or upload failed
      * 500 — ffprobe, ffmpeg cut, or DB commit failed
    """
    lineup = await get_lineup_orm(db, lineup_id)
    if lineup is None:
        raise HTTPException(status_code=404, detail="Lineup not found")
    return await pane_shift_window_service.shift_pane_window(
        db, lineup, pane, body,
    )
