"""Repository for the discovery domain — sources, fetches, and discovered jobs.

Per the layered-architecture rule (apps/myjobhunter/CLAUDE.md): routes
never touch the ORM, services orchestrate, repositories return ORM rows.
Every public function takes ``user_id`` and filters by it — tenant
scoping is mandatory.

Three logical sections (sources / fetches / discovered_jobs) live in
one module because they share a domain and are typically used together
by the fetch service. Splitting into three files would add navigation
overhead with no benefit.
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from platform_shared.repositories.audited_writes import lock_rows, update_rows, upsert_row
from sqlalchemy import Column, DefaultClause, desc, func, nulls_last, outerjoin, select
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.discovered_job_state import DiscoveredJobState
from app.db.rejected_row import rejected_row_reason
from app.db.unfit_columns import unfit_columns
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.discovery.discovery_fetch import DiscoveryFetch
from app.repositories.discovery.discovery_inbox_repository import (
    discovered_state_predicate,
)

logger = logging.getLogger(__name__)


# ===========================================================================
# discovery_fetches
# ===========================================================================


async def start_fetch(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    discovery_source_id: uuid.UUID,
    source: str,
) -> DiscoveryFetch:
    """Insert a row representing an in-flight fetch. Returns the row."""
    row = DiscoveryFetch(
        user_id=user_id,
        discovery_source_id=discovery_source_id,
        source=source,
        started_at=datetime.now(timezone.utc),
        status="running",
    )
    db.add(row)
    await db.flush()
    await db.refresh(row)
    return row


async def complete_fetch(
    db: AsyncSession,
    fetch: DiscoveryFetch,
    *,
    status: str,
    fetched_count: int = 0,
    new_count: int = 0,
    updated_count: int = 0,
    http_status: int | None = None,
    error_message: str | None = None,
) -> None:
    """Mark a running fetch row as complete."""
    now = datetime.now(timezone.utc)
    fetch.completed_at = now
    fetch.status = status
    fetch.fetched_count = fetched_count
    fetch.new_count = new_count
    fetch.updated_count = updated_count
    if http_status is not None:
        fetch.http_status = http_status
    if error_message is not None:
        fetch.error_message = error_message[:1000]
    if fetch.started_at is not None:
        fetch.duration_ms = int(
            (now - fetch.started_at).total_seconds() * 1000,
        )
    await db.flush()


async def lock_stale_fetches(
    db: AsyncSession,
    *,
    cutoff: datetime,
) -> list[DiscoveryFetch]:
    """discovery_fetches stuck in 'running' since before ``cutoff``, locked for update.

    Every user's rows: the startup reaper marks each one as its owner.
    """
    return await lock_rows(
        db, DiscoveryFetch,
        DiscoveryFetch.status == "running",
        DiscoveryFetch.started_at < cutoff,
    )


async def mark_reaped(db: AsyncSession, fetch: DiscoveryFetch) -> None:
    """Mark a zombie ``running`` fetch (a crashed backend left it) as 'error'."""
    fetch.status = "error"
    fetch.error_message = "reaped: server restart or stuck >30min"
    await db.flush()


# ===========================================================================
# discovered_jobs
# ===========================================================================


# Columns a re-fetch refreshes from the latest feed. Everything else (state
# such as dismissed_at, saved_at, score) is left as the user or scorer set it.
# source_expires_at is refreshed so a re-listed posting that pushed its close
# date out is honored.
_REFRESHED_ON_REFETCH: tuple[str, ...] = (
    "title", "company_name", "location", "remote_type", "description",
    "description_normalized", "content_hash", "posted_at", "salary_min",
    "salary_max", "salary_currency", "salary_period", "source_expires_at",
    "raw_payload",
)


def _refetched_values(raw: dict[str, Any]) -> dict[str, Any]:
    """The refreshed columns as the new insert would have written them.

    A column the posting leaves out takes its insert value, the column's server
    default (``remote_type`` 'unknown', ``salary_currency`` 'USD') or NULL, as
    the ``EXCLUDED`` row of the former ``ON CONFLICT DO UPDATE`` did.
    """
    columns = DiscoveredJob.__table__.c
    return {
        name: raw[name] if name in raw else _server_default(columns[name])
        for name in _REFRESHED_ON_REFETCH
    }


def _server_default(column: Column[Any]) -> object:
    default = column.server_default
    return default.arg if isinstance(default, DefaultClause) else None


async def upsert_postings(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    fetch_id: uuid.UUID,
    postings: list[dict[str, Any]],
) -> tuple[int, int, int]:
    """Bulk upsert normalized postings, returning (new, updated, failed) counts.

    Idempotent on the ``(user_id, source, source_external_id)`` UNIQUE
    constraint — re-fetching the same posting advances ``updated_at``
    and ``raw_payload`` without resetting state columns
    (``dismissed_at``, ``saved_at``, ``score``, etc.).

    Each posting is written in its own savepoint: one whose values Postgres
    refuses is logged, counted as failed and left out, and the rest are saved.
    Any other database error is raised.
    """
    if not postings:
        return (0, 0, 0)

    new_count = updated_count = failed_count = 0

    for raw in postings:
        now = datetime.now(timezone.utc)
        try:
            async with db.begin_nested():
                _, created = await upsert_row(
                    db, DiscoveredJob,
                    DiscoveredJob.user_id == user_id,
                    DiscoveredJob.source == raw["source"],
                    DiscoveredJob.source_external_id == raw["source_external_id"],
                    create={**raw, "user_id": user_id, "fetch_id": fetch_id,
                            "created_at": now, "updated_at": now},
                    update={**_refetched_values(raw), "fetch_id": fetch_id, "updated_at": now,
                            # Seen again, so it's not expired anymore (it reappeared in a fetch).
                            "expired_at": None},
                )
        except DBAPIError as exc:
            reason = rejected_row_reason(exc)
            if reason is None:
                raise
            logger.error(
                "discovery posting not saved: source=%s external_id=%.80s reason=%s unfit=%s",
                raw["source"], raw["source_external_id"], reason,
                unfit_columns(DiscoveredJob, raw),
            )
            failed_count += 1
            continue
        if created:
            new_count += 1
        else:
            updated_count += 1

    return (new_count, updated_count, failed_count)


async def mark_missing_as_expired(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    discovery_source_id: uuid.UUID,
    seen_external_ids: list[str],
) -> int:
    """Mark previously-active postings that vanished from this fetch as expired.

    Given the ``source_external_id`` values one saved search's fetch returned,
    set ``expired_at = now()`` on every active row that search last fetched
    (``fetch_id`` is one of its fetches) whose id is NOT in the set. Another
    saved search's rows are never touched, even of the same source. "Active"
    is ``expired_at IS NULL``; expired rows keep their original timestamp.

    Returns the number of rows newly marked expired (for audit logging).

    CRITICAL: the caller MUST only invoke this after a fetch that genuinely
    succeeded AND returned a non-empty result set. On an empty or failed cycle
    every active row of the search would be "missing" and get expired. This
    function trusts the caller, so the guard lives in
    ``discovery_fetch_service.fetch_source`` where success and non-emptiness
    are known.
    """
    if not seen_external_ids:
        # Defensive backstop for the caller's guard: never mass-expire on an
        # empty set. The service is responsible for not calling us here, but
        # a no-op is the only safe behavior if it slips through.
        return 0

    expired = await update_rows(
        db, DiscoveredJob,
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.fetch_id.in_(select(DiscoveryFetch.id).where(
            DiscoveryFetch.discovery_source_id == discovery_source_id)),
        DiscoveredJob.expired_at.is_(None),
        DiscoveredJob.source_external_id.notin_(seen_external_ids),
        values={"expired_at": datetime.now(timezone.utc)},
    )
    return len(expired)


async def mark_unseen_as_expired(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    source: str,
    last_seen_before: datetime,
    seen_external_ids: list[str],
) -> int:
    """Expire ``source`` postings no fetch has returned since ``last_seen_before``.

    For sources whose fetch isn't the complete listing. Last seen is the start
    of the fetch that last saved the row (``fetch_id``), else its discovery.
    Covers every saved search of that source, so a paused or deleted search's
    postings age out too. Rows with a declared ``source_expires_at`` are left to
    it, and ids in ``seen_external_ids`` were just returned (the operator's
    filters may have kept them from being saved again).

    Never touches what the user kept: saved, saved then dismissed (Restore
    returns it to Saved), or promoted. Only a declared close date ends those.

    Returns the number of rows newly marked expired.
    """
    last_fetched_at = (
        select(DiscoveryFetch.started_at)
        .where(DiscoveryFetch.id == DiscoveredJob.fetch_id)
        .scalar_subquery()
    )
    expired = await update_rows(
        db, DiscoveredJob,
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.source == source,
        DiscoveredJob.expired_at.is_(None),
        DiscoveredJob.source_expires_at.is_(None),
        DiscoveredJob.source_external_id.notin_(seen_external_ids),
        DiscoveredJob.saved_at.is_(None),
        DiscoveredJob.saved_before_dismissed_at.is_(None),
        DiscoveredJob.promoted_application_id.is_(None),
        func.coalesce(last_fetched_at, DiscoveredJob.discovered_at) < last_seen_before,
        values={"expired_at": datetime.now(timezone.utc)},
    )
    return len(expired)


async def list_discovered(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    state: DiscoveredJobState = "inbox",
    limit: int = 50,
    offset: int = 0,
    source_id: uuid.UUID | None = None,
) -> list[tuple[DiscoveredJob, uuid.UUID | None]]:
    """List discovered jobs scoped to user, each with its saved search's id.

    Which rows each ``state`` holds is ``discovered_state_predicate``'s call
    (shared with the pagination and coverage counts). The dismissed view is
    newest-dismissed first; the others are highest score first. ``id`` breaks
    ties in both, so offset pages never skip or repeat a row.

    source_id:
      When provided, restricts results to rows whose fetch_id points to a
      DiscoveryFetch whose discovery_source_id matches.  Uses a LEFT JOIN
      on discovery_fetches to also return each row's ``discovery_source_id``
      (no N+1).
    """
    # Always join discovery_fetches so we can return discovery_source_id
    # with each row without a second round-trip.  LEFT JOIN keeps rows whose
    # fetch_id is NULL (legacy rows or fetch reaped after SET NULL cascade).
    stmt = (
        select(DiscoveredJob, DiscoveryFetch.discovery_source_id)
        .select_from(
            outerjoin(
                DiscoveredJob,
                DiscoveryFetch,
                DiscoveredJob.fetch_id == DiscoveryFetch.id,
            )
        )
        .where(DiscoveredJob.user_id == user_id, *discovered_state_predicate(state))
    )
    if source_id is not None:
        stmt = stmt.where(DiscoveryFetch.discovery_source_id == source_id)

    if state == "dismissed":
        order = (desc(DiscoveredJob.dismissed_at), desc(DiscoveredJob.id))
    else:
        order = (
            nulls_last(desc(DiscoveredJob.score)),
            desc(DiscoveredJob.discovered_at),
            desc(DiscoveredJob.id),
        )
    stmt = stmt.order_by(*order).limit(limit).offset(offset)

    result = await db.execute(stmt)
    return [(job, source_id) for job, source_id in result.all()]


async def get_discovered(
    db: AsyncSession, job_id: uuid.UUID, user_id: uuid.UUID, *, for_update: bool = False,
) -> DiscoveredJob | None:
    """``for_update`` locks the row until commit, so concurrent triage writes
    (Promote vs Dismiss/Save) serialize, and reloads it past the identity map."""
    stmt = select(DiscoveredJob).where(
        DiscoveredJob.id == job_id,
        DiscoveredJob.user_id == user_id,
    )
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def dismiss_discovered(
    db: AsyncSession, job: DiscoveredJob, *, reason: str | None = None,
) -> None:
    """Mark a loaded discovered job as dismissed. Idempotent.

    ``reason`` is an optional structured signal used for future scoring
    iterations. The CHECK constraint enforces the enum at the DB layer;
    callers should validate / coerce before calling.
    """
    if job.saved_at is not None:
        # The state CHECK constraint forbids both being set; remember the save
        # so undo-dismiss can put the posting back in Saved.
        job.saved_before_dismissed_at = job.saved_at
        job.saved_at = None
    if job.dismissed_at is None:
        job.dismissed_at = datetime.now(timezone.utc)
    if reason is not None:
        job.dismissed_reason = reason
    await db.flush()


async def record_score(
    db: AsyncSession, job: DiscoveredJob, *, score: int, score_reason: str,
) -> None:
    """Write a scoring result onto a loaded discovered job, timestamped now."""
    job.score = score
    job.score_reason = score_reason
    job.scored_at = datetime.now(timezone.utc)
    db.add(job)
    await db.flush()


async def save_discovered(db: AsyncSession, job: DiscoveredJob) -> None:
    """Mark a loaded discovered job as saved (kept for later). Idempotent."""
    if job.dismissed_at is not None:
        job.dismissed_at = None
        job.dismissed_reason = None
    job.saved_before_dismissed_at = None
    if job.saved_at is None:
        job.saved_at = datetime.now(timezone.utc)
    await db.flush()


async def get_restorable(
    db: AsyncSession, job_id: uuid.UUID, user_id: uuid.UUID,
) -> DiscoveredJob | None:
    """The caller's posting, locked, iff the Dismissed view lists it.

    Restore takes only those rows (same predicate), so it never moves a posting
    into no view. None (→ 404 in the service) when the job isn't the caller's,
    isn't dismissed, has expired/closed, or is an application.
    """
    stmt = (
        select(DiscoveredJob)
        .where(
            DiscoveredJob.id == job_id,
            DiscoveredJob.user_id == user_id,
            *discovered_state_predicate("dismissed"),
        )
        .with_for_update()
        .execution_options(populate_existing=True)
    )
    return (await db.execute(stmt)).scalar_one_or_none()


async def undo_dismiss_discovered(db: AsyncSession, job: DiscoveredJob) -> None:
    """Clear a loaded job's dismissal: back to Saved if it was saved when
    dismissed (keeping its original save time), otherwise to the inbox."""
    job.dismissed_at = None
    job.dismissed_reason = None
    job.saved_at = job.saved_before_dismissed_at
    job.saved_before_dismissed_at = None
    await db.flush()


async def list_unscored_for_user(
    db: AsyncSession, user_id: uuid.UUID, *, limit: int = 20,
) -> list[DiscoveredJob]:
    """Return the freshest unscored postings for the user.

    Used by the Phase C scoring loop after a fetch cycle. Filters out
    rows the operator has already triaged (dismissed / saved / promoted)
    so we don't waste tokens scoring rows the operator no longer cares
    about.
    """
    stmt = (
        select(DiscoveredJob)
        .where(
            DiscoveredJob.user_id == user_id,
            DiscoveredJob.score.is_(None),
            DiscoveredJob.dismissed_at.is_(None),
            DiscoveredJob.saved_at.is_(None),
            DiscoveredJob.promoted_application_id.is_(None),
        )
        .order_by(desc(DiscoveredJob.discovered_at))
        .limit(limit)
    )
    result = await db.execute(stmt)
    return list(result.scalars().all())
