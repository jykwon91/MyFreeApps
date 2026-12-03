"""Data access for ``sms_signup_links`` (tenants' own text sign-up links).

A link is only ever found by the keyed code of its token, never listed.
"""
from __future__ import annotations

import datetime as _dt
import uuid
from collections.abc import Collection

from sqlalchemy import delete, select
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.rent.sms_signup_link import SmsSignupLink


async def create(db: AsyncSession, link: SmsSignupLink) -> SmsSignupLink:
    db.add(link)
    await db.flush()
    return link


async def get_live_by_hash(
    db: AsyncSession, token_hash: str, *, now: _dt.datetime, for_update: bool = False,
) -> SmsSignupLink | None:
    """The link with this code if it hasn't expired or recorded a yes.

    ``for_update`` locks the row, so two sends through one link can't both
    record a yes.
    """
    stmt = select(SmsSignupLink).where(
        SmsSignupLink.token_hash == token_hash,
        SmsSignupLink.expires_at > now,
        SmsSignupLink.used_at.is_(None),
    )
    if for_update:
        stmt = stmt.with_for_update()
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


async def mark_used(db: AsyncSession, link: SmsSignupLink, *, now: _dt.datetime) -> None:
    link.used_at = now
    await db.flush()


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
