"""Repository for ``listing_blackouts`` — date-range blocks on a listing.

Used by:
- the outbound iCal serializer (``list_by_listing``)
- the inbound iCal poll job (``record_feed_event``, ``delete_missing_uids``)
- the service that removes a channel_listing (``delete_by_listing_and_source``)
- the blackout notes + attachment endpoints (``get_by_id_scoped``, ``update_notes``)
- booking-email ingestion and the review queue (``record_emailed_booking``, ``set_host_notes``, ``refresh``)
"""
import uuid
from datetime import date

from platform_shared.repositories.audited_writes import delete_rows
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.listings.listing import Listing
from app.models.listings.listing_blackout import ListingBlackout
from app.repositories.listings import listing_blackout_attachment_repo


async def list_by_listing(
    db: AsyncSession, listing_id: uuid.UUID,
) -> list[ListingBlackout]:
    """Return every blackout for a listing, regardless of source.

    Ordered by ``starts_on`` asc so the outbound iCal serializer produces
    a deterministic VEVENT order (helps consumer dedup and cache
    behaviour).
    """
    result = await db.execute(
        select(ListingBlackout)
        .where(ListingBlackout.listing_id == listing_id)
        .order_by(ListingBlackout.starts_on.asc(), ListingBlackout.id.asc())
    )
    return list(result.scalars().all())


async def upsert_by_uid(
    db: AsyncSession,
    *,
    listing_id: uuid.UUID,
    source: str,
    source_event_id: str,
    starts_on: date,
    ends_on: date,
) -> ListingBlackout:
    """Insert or update a blackout row keyed on (listing_id, source, uid).

    Returns the persisted row. Re-running the poll with an unchanged
    VEVENT is a no-op (dates match, row stays). A re-run with new dates
    updates the row in place.
    """
    existing = await _get_by_uid(db, listing_id=listing_id, source=source, uid=source_event_id)
    if existing is not None:
        # Only update the date fields — host_notes is host-owned and must
        # survive re-polls. Never assign host_notes here.
        existing.starts_on = starts_on
        existing.ends_on = ends_on
        await db.flush()
        return existing

    row = ListingBlackout(
        listing_id=listing_id,
        source=source,
        source_event_id=source_event_id,
        starts_on=starts_on,
        ends_on=ends_on,
    )
    db.add(row)
    await db.flush()
    return row


async def _same_stay(
    db: AsyncSession,
    *,
    listing_id: uuid.UUID,
    source: str,
    starts_on: date,
    ends_on: date,
    excluding_uids: set[str] | None = None,
) -> ListingBlackout | None:
    """The channel's booking on these exact dates. Of several, the latest: the
    earlier guests cancelled."""
    stmt = select(ListingBlackout).where(
        ListingBlackout.listing_id == listing_id,
        ListingBlackout.source == source,
        ListingBlackout.source_event_id.is_not(None),
        ListingBlackout.starts_on == starts_on,
        ListingBlackout.ends_on == ends_on,
    )
    if excluding_uids:
        stmt = stmt.where(ListingBlackout.source_event_id.notin_(excluding_uids))
    return (await db.execute(stmt.order_by(ListingBlackout.created_at.desc()).limit(1))).scalar_one_or_none()


async def _get_by_uid(
    db: AsyncSession, *, listing_id: uuid.UUID, source: str, uid: str,
) -> ListingBlackout | None:
    return (await db.execute(
        select(ListingBlackout).where(
            ListingBlackout.listing_id == listing_id,
            ListingBlackout.source == source,
            ListingBlackout.source_event_id == uid,
        )
    )).scalar_one_or_none()


async def _merge_into(db: AsyncSession, kept: ListingBlackout, other: ListingBlackout) -> None:
    """Fold another row for the same booking into ``kept``, with its notes and files."""
    if other.host_notes and other.host_notes not in (kept.host_notes or ""):
        kept.host_notes = "\n".join(filter(None, [other.host_notes, kept.host_notes]))
    await listing_blackout_attachment_repo.move_to_blackout(db, from_id=other.id, to_id=kept.id)
    await db.delete(other)
    await db.flush()


async def record_feed_event(
    db: AsyncSession,
    *,
    listing_id: uuid.UUID,
    source: str,
    uid: str,
    starts_on: date,
    ends_on: date,
    feed_uids: set[str],
) -> ListingBlackout:
    """Insert or update the row for one event of a channel's feed.

    A row on the same dates that the feed doesn't list under its own id is this
    booking, known by another id: added from its email, or renamed by the
    channel. It takes the feed's id, so the host's notes and files stay with it.
    When the feed's id already has a row for those dates, the other is the same
    booking read from its email later, and the two become one.
    """
    listed = await _get_by_uid(db, listing_id=listing_id, source=source, uid=uid)
    unlisted = await _same_stay(
        db, listing_id=listing_id, source=source,
        starts_on=starts_on, ends_on=ends_on, excluding_uids=feed_uids,
    )
    if unlisted is not None:
        if listed is None:
            unlisted.source_event_id = uid
            await db.flush()
            return unlisted
        if (listed.starts_on, listed.ends_on) == (starts_on, ends_on):
            await _merge_into(db, listed, unlisted)
    return await upsert_by_uid(
        db, listing_id=listing_id, source=source, source_event_id=uid,
        starts_on=starts_on, ends_on=ends_on,
    )


async def record_emailed_booking(
    db: AsyncSession,
    *,
    listing_id: uuid.UUID,
    source: str,
    email_message_id: str,
    starts_on: date,
    ends_on: date,
) -> ListingBlackout:
    """The row for a booking read from its email: the one the channel's feed
    already added for those dates, or else a row keyed on the email.

    A row with notes is left alone: they may name another guest, who booked the
    same dates and cancelled."""
    row = await _same_stay(
        db, listing_id=listing_id, source=source, starts_on=starts_on, ends_on=ends_on,
    )
    if row is not None and row.host_notes is None:
        return row
    return await upsert_by_uid(
        db, listing_id=listing_id, source=source, source_event_id=email_message_id,
        starts_on=starts_on, ends_on=ends_on,
    )


async def delete_missing_uids(
    db: AsyncSession,
    *,
    listing_id: uuid.UUID,
    source: str,
    keep_uids: set[str],
    ending_after: date,
) -> int:
    """Delete blackouts for (listing, source) whose UID is not in ``keep_uids``.

    A UID disappearing from the feed is taken as a cancellation, but only for a
    stay that ends after ``ending_after``: channels stop listing a stay once
    it's over. Returns the number of rows deleted.
    """
    # Only rows with a UID are feed rows. (Manual rows have source != channel
    # slug and are never affected.) With nothing to keep, every current or future feed row goes.
    criteria = [
        ListingBlackout.listing_id == listing_id,
        ListingBlackout.source == source,
        ListingBlackout.source_event_id.is_not(None),
        ListingBlackout.ends_on > ending_after,
    ]
    if keep_uids:
        criteria.append(ListingBlackout.source_event_id.notin_(keep_uids))
    return len(await delete_rows(db, ListingBlackout, *criteria))


async def create(
    db: AsyncSession,
    *,
    listing_id: uuid.UUID,
    starts_on: date,
    ends_on: date,
    source: str,
    source_event_id: str | None = None,
) -> ListingBlackout:
    """Create a single blackout row.

    Used by the unified calendar viewer's E2E seed path (where the
    iCal poll job is bypassed). Production blackout writes go through
    ``upsert_by_uid`` instead — that path is idempotent on the
    (listing, source, uid) key. This function does NOT enforce any
    upsert: callers must dedupe upstream.
    """
    row = ListingBlackout(
        listing_id=listing_id,
        starts_on=starts_on,
        ends_on=ends_on,
        source=source,
        source_event_id=source_event_id,
    )
    db.add(row)
    await db.flush()
    return row


async def delete_by_id_scoped_to_organization(
    db: AsyncSession,
    *,
    blackout_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> bool:
    """Hard-delete a blackout, scoped via JOIN to the parent listing's org.

    The blackout row has no tenant column — isolation is enforced
    through the ``listings.organization_id`` link. Returns True if a
    row was deleted, False otherwise.
    """
    result = await db.execute(
        select(ListingBlackout)
        .join(Listing, Listing.id == ListingBlackout.listing_id)
        .where(
            ListingBlackout.id == blackout_id,
            Listing.organization_id == organization_id,
        )
    )
    row = result.scalar_one_or_none()
    if row is None:
        return False
    await db.delete(row)
    await db.flush()
    return True


async def get_by_id_scoped_to_organization(
    db: AsyncSession,
    *,
    blackout_id: uuid.UUID,
    organization_id: uuid.UUID,
    for_update: bool = False,
) -> ListingBlackout | None:
    """Fetch a blackout row, scoped via JOIN to the parent listing's org.

    Returns None if the blackout does not exist OR belongs to a different org.
    Used by the notes-update and attachment endpoints for tenant-scoped access.
    ``for_update=True`` locks the blackout row (not the listing) until the
    transaction ends.
    """
    query = (
        select(ListingBlackout)
        .join(Listing, Listing.id == ListingBlackout.listing_id)
        .where(
            ListingBlackout.id == blackout_id,
            Listing.organization_id == organization_id,
            Listing.deleted_at.is_(None),
        )
    )
    if for_update:
        query = query.with_for_update(of=ListingBlackout)
    result = await db.execute(query)
    return result.scalar_one_or_none()


async def lock_by_id(db: AsyncSession, blackout_id: uuid.UUID) -> ListingBlackout | None:
    """Lock a blackout row by id, whatever state its listing is in; None if it's gone.

    For a commit-outcome check on a row the caller just wrote under it.
    """
    result = await db.execute(
        select(ListingBlackout).where(ListingBlackout.id == blackout_id).with_for_update()
    )
    return result.scalar_one_or_none()


async def update_notes(
    db: AsyncSession,
    *,
    blackout_id: uuid.UUID,
    host_notes: str | None,
) -> None:
    """Update only the host_notes column on a blackout row.

    The iCal poller MUST NOT call this function — only the explicit
    PATCH /listings/blackouts/{id} endpoint does. Kept narrow so the
    accidental-overwrite risk is minimised.
    """
    result = await db.execute(
        select(ListingBlackout).where(ListingBlackout.id == blackout_id)
    )
    row = result.scalar_one()
    row.host_notes = host_notes
    await db.flush()


async def delete_by_listing_and_source(
    db: AsyncSession, listing_id: uuid.UUID, source: str,
) -> int:
    """Delete every blackout for (listing, source).

    Called when removing a channel_listing — the linked channel's imported
    blackouts must be cleaned up. Manual blackouts (source = ``manual``)
    are preserved by definition since they wouldn't share a source slug
    with any channel.
    """
    return len(await delete_rows(
        db,
        ListingBlackout,
        ListingBlackout.listing_id == listing_id,
        ListingBlackout.source == source,
    ))


async def set_host_notes(db: AsyncSession, blackout: ListingBlackout, host_notes: str) -> None:
    """Set host_notes on a blackout just created by booking-email ingestion."""
    blackout.host_notes = host_notes
    await db.flush()


async def refresh(db: AsyncSession, blackout: ListingBlackout) -> None:
    """Reload a flushed blackout so server-set columns are populated."""
    await db.refresh(blackout)
