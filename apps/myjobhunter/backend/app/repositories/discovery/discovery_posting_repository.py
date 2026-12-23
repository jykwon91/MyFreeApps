"""Write one fetch's normalized postings into ``discovered_jobs``: one row per posting.

A row is found by its identity, ``(user_id, source, source_external_id)``. Every
listing also gets a ``fingerprint`` (company, title, location bucket), and the
stored rows sharing it are the candidates it may be a copy of: JSearch lists one
posting once per publisher, each under its own id, and a repost gets a new id.
``app.core.posting_twin_policy`` decides which stored posting (``content_hash``)
a listing is a copy of, by comparing descriptions, and what to do about it:

- a copy of a posting the user dismissed or applied to within the window is
  not saved: that decision stands, and the posting doesn't come back under a
  new id or get scored again;
- a copy of a posting another row lists is not saved either; that row is
  confirmed seen, takes the copy's salary if it had none and, when the copy
  is the company board's listing of an aggregator row, moves to it;
- a copy of a posting whose row has expired or closed brings that row back (a
  repost), with its score and save;
- anything else is a new posting.

A listing whose own row is stored is refreshed as before, unless another row
holds its posting: then a row the user never acted on is retired (expired) as a
copy, or takes the posting over when the holder has expired or is an
aggregator copy of this company-board row.

This module loads, locks and writes; the policy decides. One user's postings are
written by one fetch or triage write at a time (``lock_users_postings``). Each
listing locks its own row, then the one undismissed row of its posting;
dismissed rows are only read. Holding back a copy (``skip``) writes nothing, so
a dismissal stops holding back copies under other ids 90 days after the row was
last written (``posting_twin_policy.suppresses``).

Split out of ``discovery_repository`` per the no-growth file-size policy.
"""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from platform_shared.repositories.audited_writes import lock_rows, upsert_row
from sqlalchemy import Column, DefaultClause, exists, select
from sqlalchemy.exc import DBAPIError, IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.description_similarity import containment, descriptions_match, word_pairs
from app.core.posting_fingerprint import cluster_hash, posting_fingerprint
from app.core.posting_twin_policy import decide, matching_row
from app.core.twin_action import TwinAction
from app.db.rejected_row import rejected_row_reason
from app.db.unfit_columns import unfit_columns
from app.db.violated_constraint import violated_constraint_name
from app.models.discovery.discovered_job import DiscoveredJob
from app.repositories.discovery.discovery_duplicate_repository import TWIN_INDEX_NAME, lock_users_postings
from app.schemas.discovery.posting_upsert_counts import PostingUpsertCounts
from app.schemas.discovery.posting_write_outcome import PostingWriteOutcome

logger = logging.getLogger(__name__)

# Columns a re-fetch refreshes from the latest feed. Everything else (state
# such as dismissed_at, saved_at, score) is left as the user or scorer set it.
# source_expires_at is refreshed so a re-listed posting that pushed its close
# date out is honored. content_hash is set by the caller.
_REFRESHED_ON_REFETCH: tuple[str, ...] = (
    "title", "company_name", "location", "remote_type", "description",
    "description_normalized", "fingerprint", "posted_at", "salary_min",
    "salary_max", "salary_currency", "salary_period", "source_expires_at",
    "raw_payload",
)
# Where the posting is listed: what a row taking a copy's place adopts.
_IDENTITY: tuple[str, ...] = ("source", "source_external_id", "source_publisher", "source_url")
_SALARY: tuple[str, ...] = ("salary_min", "salary_max", "salary_currency", "salary_period")
_SCORE: tuple[str, ...] = ("score", "score_reason", "scored_at", "scoring_extraction_log_id")
# Every action but the inserts, which report what the upsert did.
_OUTCOMES: dict[TwinAction, PostingWriteOutcome] = {
    "skip": "twin", "confirm": "twin", "confirm_take_over": "twin", "revive": "updated",
    "refresh": "updated", "refresh_without_hash": "updated",
    "retire": "twin", "retire_confirm": "twin", "hand_over": "updated",
}


async def upsert_postings(
    db: AsyncSession,
    *,
    user_id: uuid.UUID,
    fetch_id: uuid.UUID,
    postings: list[dict[str, Any]],
) -> PostingUpsertCounts:
    """Save normalized postings, each with its ``fingerprint``; return the counts.

    Re-fetching a posting advances ``updated_at`` and ``raw_payload`` without
    resetting state columns (``dismissed_at``, ``saved_at``, ``score``, etc.).
    Copies are counted as twins, not saved, and never as failures (see the
    module doc); the fetch service logs the counts once per fetch.

    Each posting is written in its own savepoint: one whose values Postgres
    refuses is logged, counted as failed and left out, and the rest are saved.
    A violation of ``TWIN_INDEX_NAME`` is logged and counted as a twin. It is a
    backstop: while every writer of hashes and dismissals (fetch, Save,
    Restore, Promote) takes ``lock_users_postings``, no write can bring a
    holder back between the lookup and the insert. Any other database error is
    raised.
    """
    counts = PostingUpsertCounts()
    if not postings:
        return counts
    await lock_users_postings(db, user_id)
    for raw in postings:
        posting = {**raw, "fingerprint": posting_fingerprint(
            raw.get("company_name"), raw.get("title"), raw.get("location"), raw.get("remote_type"),
        )}
        try:
            async with db.begin_nested():
                outcome, holder_external_id = await _write_posting(db, user_id, fetch_id, posting)
        except DBAPIError as exc:
            if isinstance(exc, IntegrityError) and violated_constraint_name(exc) == TWIN_INDEX_NAME:
                logger.warning(
                    "discovery posting hit the twin index (backstop): source=%s external_id=%.80s holders=%s",
                    raw["source"], raw["source_external_id"], await _holder_external_ids(db, user_id, posting),
                )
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


async def _write_posting(
    db: AsyncSession, user_id: uuid.UUID, fetch_id: uuid.UUID, posting: dict[str, Any],
) -> tuple[PostingWriteOutcome, str | None]:
    """Save one posting. Returns what happened, and the stored row it confirmed, if any."""
    now = datetime.now(timezone.utc)
    fingerprint = posting["fingerprint"]
    own_rows = await lock_rows(
        db, DiscoveredJob,
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.source == posting["source"],
        DiscoveredJob.source_external_id == posting["source_external_id"],
    )
    own = own_rows[0] if own_rows else None
    if fingerprint is None:
        return await _upsert(db, user_id, fetch_id, posting, now, content_hash=None), None
    if own is not None and own.fingerprint == fingerprint and own.content_hash is not None:
        # Still a listing of the posting it belongs to.
        return await _upsert(db, user_id, fetch_id, posting, now, content_hash=own.content_hash), None

    candidates = await _candidates(db, user_id, fingerprint, own)
    matched = matching_row(posting.get("description"), candidates, now)
    content_hash = matched.content_hash if matched is not None else None
    rows = [row for row in candidates if content_hash is not None and row.content_hash == content_hash]
    holder = next((row for row in rows if row.dismissed_at is None), None)
    if holder is not None:
        # Re-read under a lock: the decision rests on its state.
        [holder] = await lock_rows(db, DiscoveredJob, DiscoveredJob.id == holder.id)
    action = decide(own, rows, source=posting["source"], content_hash=content_hash, now=now)
    if matched is not None:
        _log_match(posting, matched, action)

    if action == "refresh" and content_hash is not None:
        # No undismissed row has it (or this row is dismissed): the posting's hash is free.
        return await _upsert(db, user_id, fetch_id, posting, now, content_hash=content_hash), None
    if action in ("insert", "refresh"):
        # A new posting: ``decide`` inserts only a listing that matched none.
        row_id = own.id if own is not None else uuid.uuid4()
        fresh = await _free_hash(db, user_id, fingerprint, row_id)
        return await _upsert(db, user_id, fetch_id, {**posting, "id": row_id}, now, content_hash=fresh), None
    if action == "refresh_without_hash":
        return await _upsert(db, user_id, fetch_id, posting, now, content_hash=None), None
    confirmed = None
    if action in ("retire", "retire_confirm"):
        await _retire(db, _named(own), now)
    if action in ("confirm", "confirm_take_over", "retire_confirm"):
        confirmed = await _confirm(
            db, _named(holder), posting, fetch_id, take_over=action == "confirm_take_over", now=now,
        )
    elif action == "revive":
        _take_over(_named(holder), posting, fetch_id, now)
        await db.flush()
    elif action == "hand_over":
        await _hand_over(db, _named(holder), _named(own), now)
        await _upsert(db, user_id, fetch_id, posting, now, content_hash=content_hash)
    return _OUTCOMES[action], confirmed


def _log_match(posting: dict[str, Any], matched: DiscoveredJob, action: TwinAction) -> None:
    """One line per listing judged a copy: a wrong merge is otherwise invisible."""
    share, shorter, longer = containment(
        word_pairs(posting.get("description")), word_pairs(matched.description),
    )
    logger.info(
        "discovery twin: action=%s source=%s external_id=%.80s matched=%s/%.80s containment=%.2f pairs=%d/%d",
        action, posting["source"], posting["source_external_id"], matched.source, matched.source_external_id,
        share, shorter, longer,
    )


def _named(row: DiscoveredJob | None) -> DiscoveredJob:
    """The row ``decide`` acted on: it names a holder or own-row action only when that row exists."""
    if row is None:
        raise ValueError("posting_twin_policy.decide named an action on a row that isn't stored")
    return row


async def _candidates(
    db: AsyncSession, user_id: uuid.UUID, fingerprint: str, own: DiscoveredJob | None,
) -> list[DiscoveredJob]:
    """The user's other rows with ``fingerprint``, read without a lock."""
    stmt = select(DiscoveredJob).where(
        DiscoveredJob.user_id == user_id, DiscoveredJob.fingerprint == fingerprint,
    )
    if own is not None:
        stmt = stmt.where(DiscoveredJob.id != own.id)
    result = await db.execute(stmt.execution_options(populate_existing=True))
    return list(result.scalars())


async def _free_hash(db: AsyncSession, user_id: uuid.UUID, fingerprint: str, row_id: uuid.UUID) -> str:
    """The ``content_hash`` for a new posting: the fingerprint, unless a posting already has it.

    Otherwise a fresh one: a hash keyed on this row's id could be held already,
    since a posting's hash moves to another row on a hand-over.
    """
    taken = await db.scalar(select(exists().where(
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.content_hash == fingerprint,
        DiscoveredJob.id != row_id,
    )))
    return cluster_hash(fingerprint, uuid.uuid4()) if taken else fingerprint


async def _holder_external_ids(db: AsyncSession, user_id: uuid.UUID, posting: dict[str, Any]) -> list[str]:
    """The external ids of the rows holding a posting that ``posting`` is a copy of."""
    result = await db.execute(select(DiscoveredJob).where(
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.fingerprint == posting["fingerprint"],
        DiscoveredJob.dismissed_at.is_(None),
        DiscoveredJob.content_hash.is_not(None),
    ))
    return [
        row.source_external_id[:80] for row in result.scalars()
        if descriptions_match(posting.get("description"), row.description)
    ]


async def _retire(db: AsyncSession, row: DiscoveredJob, now: datetime) -> None:
    """Expire a copy of a posting another row holds (or the user turned down); it holds none."""
    row.content_hash = None
    if row.expired_at is None:
        row.expired_at = now
    await db.flush()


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
    take_over: bool,
    now: datetime,
) -> str:
    """Record that a copy of ``holder``'s posting was just listed; return the holder's external id.

    ``updated_at`` moves in every case: ``posting_twin_policy.suppresses`` reads it as
    "last listed", so an applied posting listed again keeps holding back its copies.
    """
    holder.updated_at = now
    if take_over:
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
    content_hash: str | None,
) -> PostingWriteOutcome:
    update = {**_refetched_values(posting), "content_hash": content_hash, "fetch_id": fetch_id,
              "updated_at": now,
              # Seen again, so it's not expired anymore (it reappeared in a fetch).
              "expired_at": None}
    _, created = await upsert_row(
        db, DiscoveredJob,
        DiscoveredJob.user_id == user_id,
        DiscoveredJob.source == posting["source"],
        DiscoveredJob.source_external_id == posting["source_external_id"],
        create={**posting, "content_hash": content_hash, "user_id": user_id, "fetch_id": fetch_id,
                "created_at": now, "updated_at": now},
        update=update,
    )
    return "new" if created else "updated"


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
