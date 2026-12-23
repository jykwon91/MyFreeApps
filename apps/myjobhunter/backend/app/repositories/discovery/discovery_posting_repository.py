"""Write one fetch's normalized postings into ``discovered_jobs``: one row per posting.

A row is found by its identity, ``(user_id, source, source_external_id)``. Every
posting also gets a ``content_hash`` (``posting_fingerprint``: company, title,
location bucket), and rows sharing one are twins: the same posting seen under
another id (JSearch lists it once per publisher; a repost gets a new id) or
through another source. ``uq_discovered_user_content_hash`` lets one undismissed
row hold each hash; dismissed rows give the slot up but keep their hash.

A posting with no row of its own yet:

- is a twin, and not saved, when a row with its hash was dismissed or turned
  into an application: what the user decided about the posting stands, and it
  never comes back to the inbox (or gets scored again) under a new id;
- is a twin when another row holding the hash is still listed. That row is
  confirmed still listed, takes the posting's salary if it had none, and, when
  the posting comes from the company's own board and the row from an
  aggregator (and isn't an application), takes over the posting's source, id
  and apply link;
- brings back the row holding the hash when that row has expired or closed (a
  repost). The row keeps its score and save, so the posting is not scored again;
- is inserted otherwise.

A posting whose row already exists is refreshed as before, except when another
row holds its hash. A row the user saved or applied to is still refreshed: with
no hash while the holder is listed or an application, else taking it. Any other row is retired as a copy (expired), unless the slot should be
its: the holder has expired or closed, or this row is the company board's
listing of an aggregator copy. Then the holder hands the slot over, with its
score and save, and is expired.

One user's postings are written one fetch at a time (an advisory lock), so two
fetches never lock each other's twins in opposite order. A triage write (Save /
Restore) locks a row then its twin without that lock, so a deadlock between it
and a fetch stays possible, if rare: Postgres fails one of them.

Split out of ``discovery_repository`` per the no-growth file-size policy.
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from platform_shared.repositories.audited_writes import lock_rows, upsert_row
from sqlalchemy import Column, DefaultClause, func, select
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.discovery_source_rank import outranks
from app.core.posting_fingerprint import posting_fingerprint
from app.db.rejected_row import rejected_row_reason
from app.db.unfit_columns import unfit_columns
from app.db.violated_constraint import violated_constraint_name
from app.models.discovery.discovered_job import DiscoveredJob
from app.repositories.discovery.discovery_duplicate_repository import TWIN_INDEX_NAME
from app.schemas.discovery.posting_upsert_counts import PostingUpsertCounts
from app.schemas.discovery.posting_write_outcome import PostingWriteOutcome

logger = logging.getLogger(__name__)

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
# Where the posting is listed: what a row taking a twin's place adopts.
_IDENTITY: tuple[str, ...] = ("source", "source_external_id", "source_publisher", "source_url")
_SALARY: tuple[str, ...] = ("salary_min", "salary_max", "salary_currency", "salary_period")
_SCORE: tuple[str, ...] = ("score", "score_reason", "scored_at", "scoring_extraction_log_id")


async def upsert_postings(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    fetch_id: uuid.UUID,
    postings: list[dict[str, Any]],
) -> PostingUpsertCounts:
    """Save normalized postings, each with its ``content_hash``; return the counts.

    Re-fetching a posting advances ``updated_at`` and ``raw_payload`` without
    resetting state columns (``dismissed_at``, ``saved_at``, ``score``, etc.).
    Twins are counted, not saved, and never as failures (see the module doc);
    the fetch service logs the counts once per fetch.

    Each posting is written in its own savepoint: one whose values Postgres
    refuses is logged, counted as failed and left out, and the rest are saved.
    A twin another write stored first counts as a twin. Any other database
    error is raised.
    """
    counts = PostingUpsertCounts()
    if not postings:
        return counts
    await _lock_users_postings(db, user_id)
    for raw in postings:
        posting = {**raw, "content_hash": posting_fingerprint(
            raw.get("company_name"), raw.get("title"), raw.get("location"), raw.get("remote_type"),
        )}
        try:
            async with db.begin_nested():
                outcome, holder_external_id = await _write_posting(db, user_id, fetch_id, posting)
        except DBAPIError as exc:
            if isinstance(exc, IntegrityError) and violated_constraint_name(exc) == TWIN_INDEX_NAME:
                counts.twins += 1
                continue
            reason = rejected_row_reason(exc)
            if reason is None:
                raise
            logger.error(
                "discovery posting not saved: source=%s external_id=%.80s reason=%s unfit=%s",
                raw["source"], raw["source_external_id"], reason,
                unfit_columns(DiscoveredJob, raw),
            )
            counts.failed += 1
            continue
        if outcome == "new":
            counts.new += 1
        elif outcome == "updated":
            counts.updated += 1
        else:
            counts.twins += 1
        if holder_external_id is not None:
            counts.twin_holder_external_ids.append(holder_external_id)
    return counts


async def _lock_users_postings(db: AsyncSession, user_id: uuid.UUID) -> None:
    """Held until the transaction ends: the user's other fetches wait to write their postings."""
    key = func.hashtextextended(f"discovered_jobs:{user_id}", 0)
    await db.execute(select(func.pg_advisory_xact_lock(key)))


async def _write_posting(
    db: AsyncSession, user_id: uuid.UUID, fetch_id: uuid.UUID, posting: dict[str, Any],
) -> tuple[PostingWriteOutcome, str | None]:
    """Save one posting. Returns what happened, and the twin row it confirmed, if any."""
    now = datetime.now(timezone.utc)
    content_hash = posting["content_hash"]
    own = await lock_rows(
        db, DiscoveredJob,
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.source == posting["source"],
        DiscoveredJob.source_external_id == posting["source_external_id"],
    )
    row = own[0] if own else None
    if content_hash is None:
        return await _upsert(db, user_id, fetch_id, posting, now), None

    twins = await lock_rows(
        db, DiscoveredJob,
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.content_hash == content_hash,
        *([DiscoveredJob.id != row.id] if row is not None else []),
    )
    holder = next((twin for twin in twins if twin.dismissed_at is None), None)
    listed_holder = holder if holder is not None and _is_listed(holder, now) else None
    turned_down = any(
        twin.dismissed_at is not None or twin.promoted_application_id is not None for twin in twins
    )

    if row is not None:
        return await _refetch(db, row, holder, listed_holder, turned_down, fetch_id, posting, now)
    if listed_holder is not None:
        return "twin", await _confirm(db, listed_holder, posting, fetch_id, may_take_over=True, now=now)
    if turned_down:
        return "twin", None
    if holder is not None:
        _take_over(holder, posting, fetch_id, now)
        await db.flush()
        return "updated", None
    return await _upsert(db, user_id, fetch_id, posting, now), None


async def _refetch(
    db: AsyncSession,
    row: DiscoveredJob,
    holder: DiscoveredJob | None,
    listed_holder: DiscoveredJob | None,
    turned_down: bool,
    fetch_id: uuid.UUID,
    posting: dict[str, Any],
    now: datetime,
) -> tuple[PostingWriteOutcome, str | None]:
    """A posting whose own row exists: refresh it, unless another row now holds the posting."""
    user_id = row.user_id
    if row.dismissed_at is not None or row.content_hash == posting["content_hash"]:
        return await _upsert(db, user_id, fetch_id, posting, now), None
    if holder is None:
        if _user_kept(row) or not turned_down:
            return await _upsert(db, user_id, fetch_id, posting, now), None
        return await _retire(db, row, now), None
    if _user_kept(row):
        # Never retired. It takes the hash from a holder that has expired; while
        # the holder is listed or an application, this row has none.
        if listed_holder is not None or turned_down:
            return await _upsert(db, user_id, fetch_id, posting, now, with_hash=False), None
        await _hand_over(db, holder, row, now)
        return await _upsert(db, user_id, fetch_id, posting, now), None
    if listed_holder is not None:
        if _user_kept(listed_holder) or not outranks(row.source, listed_holder.source):
            await _retire(db, row, now)
            return "twin", await _confirm(db, listed_holder, posting, fetch_id, may_take_over=False, now=now)
    elif turned_down:
        return await _retire(db, row, now), None
    await _hand_over(db, holder, row, now)
    return await _upsert(db, user_id, fetch_id, posting, now), None


async def _retire(db: AsyncSession, row: DiscoveredJob, now: datetime) -> PostingWriteOutcome:
    """Expire a copy of a posting another row holds (or the user turned down)."""
    if row.expired_at is None:
        row.expired_at = now
        await db.flush()
    return "twin"


async def _hand_over(db: AsyncSession, holder: DiscoveredJob, row: DiscoveredJob, now: datetime) -> None:
    """``holder`` gives ``row`` its hash, its score (so it isn't scored again) and its save, and expires."""
    if row.score is None and holder.score is not None:
        for name in _SCORE:
            setattr(row, name, getattr(holder, name))
    if holder.saved_at is not None:
        row.saved_at, holder.saved_at = holder.saved_at, None
    holder.content_hash = None
    if holder.expired_at is None:
        holder.expired_at = now
    await db.flush()


async def _confirm(
    db: AsyncSession,
    holder: DiscoveredJob,
    posting: dict[str, Any],
    fetch_id: uuid.UUID,
    *,
    may_take_over: bool,
    now: datetime,
) -> str:
    """Record that a twin of ``holder`` was just listed; return the holder's external id.

    ``may_take_over``: the posting has no row of its own, so the holder can take
    its identity when the posting comes from the company's own board.
    """
    if may_take_over and holder.promoted_application_id is None and outranks(posting["source"], holder.source):
        _take_over(holder, posting, fetch_id, now)
    else:
        if posting["source"] == holder.source:
            # Seen again (under another id): the unseen-expiry sweep reads fetch_id.
            holder.fetch_id = fetch_id
        if holder.salary_min is None and holder.salary_max is None and (
            posting.get("salary_min") is not None or posting.get("salary_max") is not None
        ):
            for name in _SALARY:
                setattr(holder, name, posting.get(name))
    await db.flush()
    return holder.source_external_id


def _take_over(holder: DiscoveredJob, posting: dict[str, Any], fetch_id: uuid.UUID, now: datetime) -> None:
    """``holder`` becomes the row of ``posting``: its listing, id and latest feed values."""
    values = {
        **{name: posting.get(name) for name in _IDENTITY},
        **_refetched_values(posting),
        "fetch_id": fetch_id, "updated_at": now, "expired_at": None,
    }
    for name, value in values.items():
        setattr(holder, name, value)


async def _upsert(
    db: AsyncSession,
    user_id: uuid.UUID,
    fetch_id: uuid.UUID,
    posting: dict[str, Any],
    now: datetime,
    *,
    with_hash: bool = True,
) -> PostingWriteOutcome:
    """``with_hash=False``: refresh an existing row but leave it no hash (another row holds it)."""
    update = {**_refetched_values(posting), "fetch_id": fetch_id, "updated_at": now,
              # Seen again, so it's not expired anymore (it reappeared in a fetch).
              "expired_at": None}
    if not with_hash:
        update["content_hash"] = None
    _, created = await upsert_row(
        db, DiscoveredJob,
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.source == posting["source"],
        DiscoveredJob.source_external_id == posting["source_external_id"],
        create={**posting, "user_id": user_id, "fetch_id": fetch_id, "created_at": now, "updated_at": now},
        update=update,
    )
    return "new" if created else "updated"


def _is_listed(job: DiscoveredJob, now: datetime) -> bool:
    """Not expired and not past its declared close date (``active_only_predicate`` in Python)."""
    return job.expired_at is None and (job.source_expires_at is None or job.source_expires_at >= now)


def _user_kept(job: DiscoveredJob) -> bool:
    return (
        job.saved_at is not None
        or job.saved_before_dismissed_at is not None
        or job.promoted_application_id is not None
    )


def _refetched_values(raw: dict[str, Any]) -> dict[str, Any]:
    """The refreshed columns as the new insert would have written them.

    A column the posting leaves out takes its insert value, the column's server
    default (``remote_type`` 'unknown') or NULL (``salary_currency``), as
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
