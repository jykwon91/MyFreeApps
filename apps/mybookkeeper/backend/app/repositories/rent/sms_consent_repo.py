"""Data access for ``sms_consents`` (public text sign-ups).

The public side only ever inserts. Numbers are encrypted with a random IV, so
they can't be matched in SQL; a number is found by its keyed lookup code
(``phone_hash``) instead.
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


async def newest_choice_for_phone_hash(db: AsyncSession, phone_hash: str) -> bool | None:
    """Whether the newest sign-up with this lookup code agreed to texts, or None with no sign-up."""
    result = await db.execute(
        select(SmsConsent.consented)
        .where(SmsConsent.phone_hash == phone_hash)
        .order_by(SmsConsent.created_at.desc(), SmsConsent.id.desc())
        .limit(1),
    )
    return result.scalar_one_or_none()


async def delete_by_ids(db: AsyncSession, ids: Collection[uuid.UUID]) -> int:
    """For test cleanup only (``app/test_helpers/sms_consent_seed.py``)."""
    if not ids:
        return 0
    result = await db.execute(delete(SmsConsent).where(SmsConsent.id.in_(list(ids))))
    return result.rowcount if isinstance(result, CursorResult) else 0
