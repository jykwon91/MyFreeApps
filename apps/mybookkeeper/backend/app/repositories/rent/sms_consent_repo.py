"""Data access for ``sms_consents`` (public text sign-ups).

There is no lookup by phone number: the public side only ever inserts, and the
numbers are encrypted with a random IV, so they can't be matched in SQL anyway.
"""
from __future__ import annotations

import uuid
from collections.abc import Collection

from sqlalchemy import delete, select
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.rent.sms_consent import SmsConsent


async def create(db: AsyncSession, consent: SmsConsent) -> SmsConsent:
    db.add(consent)
    await db.flush()
    return consent


async def list_newest_first(db: AsyncSession) -> list[SmsConsent]:
    result = await db.execute(
        select(SmsConsent).order_by(SmsConsent.created_at.desc(), SmsConsent.id.desc()),
    )
    return list(result.scalars())


async def delete_by_ids(db: AsyncSession, ids: Collection[uuid.UUID]) -> int:
    """For test cleanup only (``app/test_helpers/sms_consent_seed.py``)."""
    if not ids:
        return 0
    result = await db.execute(delete(SmsConsent).where(SmsConsent.id.in_(list(ids))))
    return result.rowcount if isinstance(result, CursorResult) else 0
