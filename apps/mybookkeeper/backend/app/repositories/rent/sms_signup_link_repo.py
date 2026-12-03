"""Data access for ``sms_signup_links`` (tenants' own text sign-up links).

A link is only ever found by the keyed code of its token, never listed.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import Collection

from sqlalchemy import delete, select, update
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.rent.sms_signup_link import SmsSignupLink


async def create(db: AsyncSession, link: SmsSignupLink) -> SmsSignupLink:
    db.add(link)
    await db.flush()
    return link


async def get_live_by_hash(
    db: AsyncSession, token_hash: str, *, now: _dt.datetime,
) -> SmsSignupLink | None:
    """The link with this code if it hasn't expired or been retired (``used_at``)."""
    result = await db.execute(
        select(SmsSignupLink).where(
            SmsSignupLink.token_hash == token_hash,
            SmsSignupLink.expires_at > now,
            SmsSignupLink.used_at.is_(None),
        ),
    )
    return result.scalar_one_or_none()


async def lock_live_for_applicant(
    db: AsyncSession, applicant_id: uuid.UUID, *, now: _dt.datetime,
) -> list[SmsSignupLink]:
    """Every live link for the tenant, locked in id order.

    Taken before an answer is saved, so two answers for one tenant (through
    the same link or two of them) run one after the other, and the second
    sees the links the first retired. Locking in one order means two of them
    never wait on each other.
    """
    result = await db.execute(
        select(SmsSignupLink)
        .where(
            SmsSignupLink.applicant_id == applicant_id,
            SmsSignupLink.expires_at > now,
            SmsSignupLink.used_at.is_(None),
        )
        .order_by(SmsSignupLink.id)
        .with_for_update(),
    )
    return list(result.scalars())


async def retire_live_for_applicant(
    db: AsyncSession, applicant_id: uuid.UUID, *, now: _dt.datetime,
) -> int:
    """Stop every live link for the tenant working. Returns how many there were."""
    result = await db.execute(
        update(SmsSignupLink)
        .where(
            SmsSignupLink.applicant_id == applicant_id,
            SmsSignupLink.expires_at > now,
            SmsSignupLink.used_at.is_(None),
        )
        .values(used_at=now)
        .execution_options(synchronize_session="fetch"),
    )
    return result.rowcount if isinstance(result, CursorResult) else 0


async def list_for_applicant(db: AsyncSession, applicant_id: uuid.UUID) -> list[SmsSignupLink]:
    """For the E2E helpers only (``app/test_helpers/sms_consent_seed.py``)."""
    result = await db.execute(
        select(SmsSignupLink).where(SmsSignupLink.applicant_id == applicant_id),
    )
    return list(result.scalars())


async def delete_by_ids(db: AsyncSession, ids: Collection[uuid.UUID]) -> int:
    """For test cleanup only (``app/test_helpers/sms_consent_seed.py``)."""
    if not ids:
        return 0
    result = await db.execute(delete(SmsSignupLink).where(SmsSignupLink.id.in_(list(ids))))
    return result.rowcount if isinstance(result, CursorResult) else 0
