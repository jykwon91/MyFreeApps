import uuid
from datetime import datetime, timezone
from typing import Any

from platform_shared.repositories.audited_writes import update_rows
from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.welcome_manuals.welcome_manual import WelcomeManual

# Columns mutable via the dynamic ``update_manual`` path. Tenant-scoping
# columns (organization_id, user_id) and server-managed columns
# (id, created_at, updated_at, deleted_at) are deliberately excluded, per the
# project rule: validate field names against an explicit allowlist before
# applying dynamic updates.
_UPDATABLE_COLUMNS: frozenset[str] = frozenset({
    "property_id",
    "title",
    "intro_text",
})


async def get_by_id(
    db: AsyncSession,
    manual_id: uuid.UUID,
    organization_id: uuid.UUID,
    *,
    for_update: bool = False,
    include_deleted: bool = False,
) -> WelcomeManual | None:
    """Return the manual iff it exists, is not soft-deleted, and belongs to the org.

    ``for_update=True`` locks the manual row until the transaction ends, so
    writers that must not interleave (section add, reorder, delete) run one at a
    time per manual. SQLite ignores FOR UPDATE; Postgres honours it.

    ``include_deleted=True`` also returns a soft-deleted manual. Only for checks
    that must see rows still stored under it (a commit-outcome check).
    """
    query = select(WelcomeManual).where(
        WelcomeManual.id == manual_id,
        WelcomeManual.organization_id == organization_id,
    )
    if not include_deleted:
        query = query.where(WelcomeManual.deleted_at.is_(None))
    if for_update:
        query = query.with_for_update()
    result = await db.execute(query)
    return result.scalar_one_or_none()


async def list_by_organization(
    db: AsyncSession,
    organization_id: uuid.UUID,
    *,
    limit: int = 50,
    offset: int = 0,
) -> list[WelcomeManual]:
    """List non-deleted manuals for an organization, newest first."""
    result = await db.execute(
        select(WelcomeManual)
        .where(
            WelcomeManual.organization_id == organization_id,
            WelcomeManual.deleted_at.is_(None),
        )
        .order_by(WelcomeManual.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(result.scalars().all())


async def count_by_organization(
    db: AsyncSession,
    organization_id: uuid.UUID,
) -> int:
    """Count non-deleted manuals for an organization (powers the paginated total)."""
    result = await db.execute(
        select(func.count(WelcomeManual.id)).where(
            WelcomeManual.organization_id == organization_id,
            WelcomeManual.deleted_at.is_(None),
        )
    )
    return int(result.scalar_one() or 0)


async def create_manual(
    db: AsyncSession,
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    property_id: uuid.UUID | None,
    title: str,
    intro_text: str | None,
) -> WelcomeManual:
    manual = WelcomeManual(
        organization_id=organization_id,
        user_id=user_id,
        property_id=property_id,
        title=title,
        intro_text=intro_text,
    )
    db.add(manual)
    await db.flush()
    return manual


async def update_manual(
    db: AsyncSession,
    manual_id: uuid.UUID,
    organization_id: uuid.UUID,
    fields: dict[str, Any],
) -> WelcomeManual | None:
    """Apply allowlisted updates to a manual.

    Returns the refreshed manual, or None if it does not exist / is
    soft-deleted / belongs to a different organization.
    """
    manual = await get_by_id(db, manual_id, organization_id)
    if manual is None:
        return None
    safe_fields = {k: v for k, v in fields.items() if k in _UPDATABLE_COLUMNS}
    if not safe_fields:
        return manual
    for key, value in safe_fields.items():
        setattr(manual, key, value)
    await db.flush()
    return manual


async def soft_delete_by_id(
    db: AsyncSession,
    manual_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> bool:
    """Soft-delete a manual scoped to an organization.

    Returns True if a row was updated (manual existed and was not already
    soft-deleted), False otherwise so the route can 404 without a round trip.
    """
    return bool(await update_rows(
        db,
        WelcomeManual,
        WelcomeManual.id == manual_id,
        WelcomeManual.organization_id == organization_id,
        WelcomeManual.deleted_at.is_(None),
        values={"deleted_at": datetime.now(timezone.utc)},
    ))


async def hard_delete_by_id(
    db: AsyncSession,
    manual_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> None:
    """Hard-delete a manual scoped to an organization. Test-utility only —
    production code uses soft-delete (set deleted_at)."""
    await db.execute(
        delete(WelcomeManual).where(
            WelcomeManual.id == manual_id,
            WelcomeManual.organization_id == organization_id,
        )
    )


async def set_share(
    db: AsyncSession,
    manual_id: uuid.UUID,
    organization_id: uuid.UUID,
    *,
    share_token: str,
    share_pin: str,
) -> WelcomeManual | None:
    """Give the manual a share link and PIN (first enable, or a new link),
    starting the guess counts afresh, which also lifts a freeze. Returns None if
    the manual doesn't exist / is soft-deleted / belongs to a different org."""
    manual = await get_by_id(db, manual_id, organization_id)
    if manual is None:
        return None
    manual.share_token = share_token
    manual.share_pin = share_pin
    _clear_unlock_failures(manual)
    await db.flush()
    return manual


async def rotate_pin(
    db: AsyncSession,
    manual_id: uuid.UUID,
    organization_id: uuid.UUID,
    *,
    share_pin: str,
) -> WelcomeManual | None:
    """Rotate the PIN of an already-shared manual, starting its guess count
    afresh (which also lifts a freeze). Returns None if the manual doesn't
    exist / is soft-deleted / belongs to a different org.

    Does NOT check ``share_token is not None`` — the caller (service layer)
    is responsible for raising ``ShareNotEnabledError`` before calling this,
    since that's a distinct 404 case from "manual not found".
    """
    manual = await get_by_id(db, manual_id, organization_id)
    if manual is None:
        return None
    manual.share_pin = share_pin
    _clear_unlock_failures(manual)
    await db.flush()
    return manual


async def clear_share(
    db: AsyncSession,
    manual_id: uuid.UUID,
    organization_id: uuid.UUID,
) -> bool:
    """Revoke the share link — clears BOTH ``share_token`` and ``share_pin``,
    and the PIN's guess count and freeze with them.

    Returns True if a row was updated (manual existed, was not soft-deleted,
    and belonged to the org), False otherwise.
    """
    return bool(await update_rows(
        db,
        WelcomeManual,
        WelcomeManual.id == manual_id,
        WelcomeManual.organization_id == organization_id,
        WelcomeManual.deleted_at.is_(None),
        values={
            "share_token": None,
            "share_pin": None,
            "failed_unlock_count": 0,
            "share_frozen_at": None,
            "forgiven_unlock_count": 0,
        },
    ))


def _clear_unlock_failures(manual: WelcomeManual) -> None:
    manual.failed_unlock_count = 0
    manual.share_frozen_at = None
    manual.forgiven_unlock_count = 0


async def record_failed_unlock(
    db: AsyncSession,
    manual: WelcomeManual,
    *,
    freeze_after: int,
    now: datetime,
) -> bool:
    """Count one wrong PIN against the manual, from any network, and freeze the
    share once ``freeze_after`` have been counted. Returns True only for the
    miss that froze it, so the host is told once.

    ``manual`` must be the row the caller loaded with ``for_update=True``.
    """
    manual.failed_unlock_count += 1
    froze = manual.share_frozen_at is None and manual.failed_unlock_count >= freeze_after
    if froze:
        manual.share_frozen_at = now
    await db.flush()
    return froze


async def forgive_failed_unlocks(
    db: AsyncSession,
    manual: WelcomeManual,
    count: int,
) -> None:
    """Take a guest's own misses back off the manual's count once they got in
    (never below 0), so only failed guessing adds up toward the freeze, and
    add what was taken to ``forgiven_unlock_count``, the PIN's spent refund
    budget. No write when there is nothing to take off, the common repeat-visit
    path.

    ``manual`` must be the row the caller loaded with ``for_update=True``.
    """
    taken = min(count, manual.failed_unlock_count)
    if taken <= 0:
        return
    manual.failed_unlock_count -= taken
    manual.forgiven_unlock_count += taken
    await db.flush()


async def get_by_share_token(
    db: AsyncSession,
    share_token: str,
    *,
    for_update: bool = False,
) -> WelcomeManual | None:
    """Public lookup by share token — deliberately NOT org-scoped (the
    caller has no organization context yet). Respects soft-delete so a
    deleted manual's stale token can never resolve.

    ``for_update=True`` row-locks the manual until the transaction ends and
    reloads it (``populate_existing``) so the guess counts the caller reads
    are the committed ones. Concurrent PIN guesses then queue behind each other
    and each sees the previous guess's increment. SQLite ignores FOR UPDATE;
    Postgres honours it.
    """
    query = select(WelcomeManual).where(
        WelcomeManual.share_token == share_token,
        WelcomeManual.deleted_at.is_(None),
    )
    if for_update:
        query = query.with_for_update().execution_options(populate_existing=True)
    result = await db.execute(query)
    return result.scalar_one_or_none()
