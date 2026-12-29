"""Data access for entries. Every read and write is scoped to one user.

The categorizer's claim and its result are conditional updates, so two sweeps (or a
sweep and a manual retry) never run the same entry at once, and a result never lands
on an entry that changed (edited, moved, re-claimed) while the call was in flight:
the claim returns the entry's new ``updated_at`` and the result requires it unchanged.
"""
import uuid
from datetime import datetime, timedelta
from typing import Any

from sqlalchemy import and_, delete, func, or_, select, tuple_, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql.elements import ColumnElement

from app.core.categorizer_constants import ATTEMPT_STALE_SECONDS, MAX_AUTO_ATTEMPTS
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.category_status import CategoryStatus
from app.core.entry_list_cursor import EntryListCursor
from app.models.quick_list.entry import Entry


async def insert_idempotent(db: AsyncSession, values: dict[str, Any]) -> tuple[Entry, bool]:
    """Insert the entry unless the user already has one with this ``client_id``.

    Returns the entry and whether this call created it. A replay returns the
    first entry unchanged, whatever text it carries.
    """
    inserted = await db.execute(
        insert(Entry)
        .values(values)
        .on_conflict_do_nothing(constraint="uq_entry_user_client_id")
        .returning(Entry.id)
    )
    created = inserted.scalar_one_or_none() is not None
    result = await db.execute(
        select(Entry)
        .where(Entry.user_id == values["user_id"], Entry.client_id == values["client_id"])
        .execution_options(populate_existing=True)
    )
    return result.scalar_one(), created


async def get_for_user(db: AsyncSession, user_id: uuid.UUID, entry_id: uuid.UUID) -> Entry | None:
    result = await db.execute(select(Entry).where(Entry.id == entry_id, Entry.user_id == user_id))
    return result.scalar_one_or_none()


async def list_page(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    list_id: uuid.UUID | None,
    done: bool | None,
    search: str | None,
    cursor: EntryListCursor | None,
    limit: int,
) -> list[Entry]:
    """Up to ``limit`` entries, newest capture first, after ``cursor`` when given."""
    stmt = select(Entry).where(Entry.user_id == user_id)
    if list_id is not None:
        stmt = stmt.where(Entry.list_id == list_id)
    if done is not None:
        stmt = stmt.where(Entry.done.is_(done))
    if search:
        stmt = stmt.where(Entry.text.icontains(search, autoescape=True))
    if cursor is not None:
        # A row comparison, so Postgres range-scans the (…, captured_at, id) index.
        stmt = stmt.where(tuple_(Entry.captured_at, Entry.id) < tuple_(cursor.captured_at, cursor.id))
    stmt = stmt.order_by(Entry.captured_at.desc(), Entry.id.desc()).limit(limit)
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def save(db: AsyncSession, entry: Entry) -> Entry:
    """Flush changes to ``entry`` and reload it (``updated_at`` included)."""
    await db.flush()
    await db.refresh(entry)
    return entry


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID, entry_id: uuid.UUID) -> bool:
    result = await db.execute(
        delete(Entry).where(Entry.id == entry_id, Entry.user_id == user_id).returning(Entry.id)
    )
    return result.scalar_one_or_none() is not None


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[Entry]:
    result = await db.execute(
        select(Entry).where(Entry.user_id == user_id).order_by(Entry.captured_at, Entry.id)
    )
    return list(result.scalars().all())


def _not_in_flight(now: datetime) -> ColumnElement[bool]:
    stale_before = now - timedelta(seconds=ATTEMPT_STALE_SECONDS)
    return or_(Entry.category_attempted_at.is_(None), Entry.category_attempted_at < stale_before)


def _auto_retryable(now: datetime) -> ColumnElement[bool]:
    """Not being worked on, and owed a call or worth another try, under the attempt cap.

    Pending under the cap, or queued and never claimed (a lost manual retry, whatever
    its attempts: it spent nothing). Failed under the cap and not answered "unsure".
    Keep in step with ``app.core.auto_retry_sql``, the sweep index's predicate.
    """
    under_cap = Entry.category_attempts < MAX_AUTO_ATTEMPTS
    return and_(
        or_(
            and_(
                Entry.category_status == CategoryStatus.PENDING.value,
                or_(Entry.category_attempted_at.is_(None), under_cap),
            ),
            and_(
                Entry.category_status == CategoryStatus.FAILED.value,
                under_cap,
                Entry.category_error.is_distinct_from(CategorizerErrorCode.LOW_CONFIDENCE.value),
            ),
        ),
        _not_in_flight(now),
    )


def _queued_for_manual_retry() -> ColumnElement[bool]:
    """The state ``queue_manual_retry`` leaves: pending and not yet claimed.

    The manual claim requires it, so of several retry tasks (repeated taps, on any
    worker) the database lets exactly one claim, and none once a result has landed.
    """
    return and_(
        Entry.category_status == CategoryStatus.PENDING.value,
        Entry.category_attempted_at.is_(None),
    )


def _manually_retryable(now: datetime) -> ColumnElement[bool]:
    """Any failed entry, or a pending one whose call isn't running."""
    return or_(
        Entry.category_status == CategoryStatus.FAILED.value,
        and_(Entry.category_status == CategoryStatus.PENDING.value, _not_in_flight(now)),
    )


async def queue_manual_retry(
    db: AsyncSession, user_id: uuid.UUID, entry_id: uuid.UUID, *, now: datetime,
) -> Entry | None:
    """Mark a manually retryable entry PENDING, its last failure cleared; None when it isn't retryable.

    Counts no attempt and leaves it unclaimed (``category_attempted_at`` null), so the
    queued retry claims it once a call slot frees and every read meanwhile shows it
    pending rather than failed.
    """
    result = await db.execute(
        update(Entry)
        .where(Entry.id == entry_id, Entry.user_id == user_id, _manually_retryable(now))
        .values(
            category_status=CategoryStatus.PENDING.value,
            category_error=None,
            suggested_list_id=None,
            confidence=None,
            category_attempted_at=None,
            updated_at=now,
        )
        .returning(Entry)
        .execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()


async def claim_for_categorizing(
    db: AsyncSession, user_id: uuid.UUID, entry_id: uuid.UUID, *, now: datetime, manual: bool,
) -> Entry | None:
    """Mark the entry as being categorized at ``now``; None when it isn't claimable.

    A manual claim takes only an entry ``queue_manual_retry`` queued; an automatic one,
    any ``_auto_retryable`` entry.

    The returned entry's ``updated_at`` is the claim's version: pass it to
    ``apply_categorizer_result``.
    """
    claimable = _queued_for_manual_retry() if manual else _auto_retryable(now)
    result = await db.execute(
        update(Entry)
        .where(Entry.id == entry_id, Entry.user_id == user_id, claimable)
        .values(
            category_status=CategoryStatus.PENDING.value,
            category_attempts=Entry.category_attempts + 1,
            category_attempted_at=now,
            updated_at=now,
        )
        .returning(Entry)
        .execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()


async def apply_categorizer_result(
    db: AsyncSession,
    user_id: uuid.UUID,
    entry_id: uuid.UUID,
    *,
    claimed_version: datetime,
    values: dict[str, Any],
    refund_attempt: bool = False,
) -> bool:
    """Write the result if the entry is unchanged since its claim; False if anything touched it.

    ``refund_attempt`` gives back the attempt the claim counted, for a call that was never made.

    ``claimed_version`` is the ``updated_at`` the claim returned. Any edit, move or
    newer claim moves ``updated_at`` on, and a deleted entry matches nothing.
    """
    result = await db.execute(
        update(Entry)
        .where(
            Entry.id == entry_id,
            Entry.user_id == user_id,
            Entry.category_status == CategoryStatus.PENDING.value,
            Entry.updated_at == claimed_version,
        )
        .values(**values, **_attempt_refund(refund_attempt))
        .returning(Entry.id)
    )
    return result.scalar_one_or_none() is not None


def _attempt_refund(refund: bool) -> dict[str, Any]:
    return {"category_attempts": func.greatest(Entry.category_attempts - 1, 0)} if refund else {}


async def release_claim(
    db: AsyncSession, user_id: uuid.UUID, entry_id: uuid.UUID, *, claimed_at: datetime,
) -> bool:
    """Give up the claim made at ``claimed_at`` on a still-pending entry, so it can be claimed again now.

    False when the entry was settled, deleted or claimed by someone else since.
    """
    result = await db.execute(
        update(Entry)
        .where(
            Entry.id == entry_id,
            Entry.user_id == user_id,
            Entry.category_status == CategoryStatus.PENDING.value,
            Entry.category_attempted_at == claimed_at,
        )
        .values(category_attempted_at=None)
        .returning(Entry.id)
    )
    return result.scalar_one_or_none() is not None


async def auto_retryable_ids(
    db: AsyncSession, user_id: uuid.UUID, *, now: datetime, limit: int,
) -> list[uuid.UUID]:
    """Entries the sweep should try again, oldest capture first."""
    result = await db.execute(
        select(Entry.id)
        .where(Entry.user_id == user_id, _auto_retryable(now))
        .order_by(Entry.captured_at)
        .limit(limit)
    )
    return list(result.scalars().all())
