"""Data access for ``sms_consents`` (text sign-ups, and STOP/START replies).

The public side only ever inserts. Numbers are encrypted with a random IV, so
they can't be matched in SQL; a number is found by its keyed lookup code
(``phone_hash``) instead.
"""
from __future__ import annotations

import uuid
from collections.abc import Collection

from sqlalchemy import delete, or_, select
from sqlalchemy.engine import CursorResult
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.sms_consent_constants import SMS_CONSENT_SOURCE_WEB_FORM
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
    """Whether the newest answer with this lookup code agreed to texts, or None with no answer."""
    result = await db.execute(
        select(SmsConsent.consented)
        .where(SmsConsent.phone_hash == phone_hash)
        .order_by(SmsConsent.created_at.desc(), SmsConsent.id.desc())
        .limit(1),
    )
    return result.scalar_one_or_none()


async def newest_choice_for_tenant(
    db: AsyncSession, *, applicant_id: uuid.UUID, phone_hash: str | None,
) -> bool | None:
    """Whether the newest answer about a tenant agreed to texts, or None with no answer.

    An answer is about the tenant when it came through their own sign-up link,
    or is for the number on their record (``phone_hash``; None with no usable number).
    """
    about_tenant = SmsConsent.applicant_id == applicant_id
    if phone_hash is not None:
        about_tenant = or_(about_tenant, SmsConsent.phone_hash == phone_hash)
    result = await db.execute(
        select(SmsConsent.consented)
        .where(about_tenant)
        .order_by(SmsConsent.created_at.desc(), SmsConsent.id.desc())
        .limit(1),
    )
    return result.scalar_one_or_none()


async def list_for_applicant(db: AsyncSession, applicant_id: uuid.UUID) -> list[SmsConsent]:
    """For the E2E helpers only (``app/test_helpers/sms_consent_seed.py``)."""
    result = await db.execute(select(SmsConsent).where(SmsConsent.applicant_id == applicant_id))
    return list(result.scalars())


async def has_web_form_yes(db: AsyncSession, phone_hash: str) -> bool:
    """Whether this number ever agreed to texts on the sign-up page."""
    result = await db.execute(
        select(SmsConsent.id)
        .where(
            SmsConsent.phone_hash == phone_hash,
            SmsConsent.source == SMS_CONSENT_SOURCE_WEB_FORM,
            SmsConsent.consented.is_(True),
        )
        .limit(1),
    )
    return result.scalar_one_or_none() is not None


async def exists_for_provider_message_id(db: AsyncSession, provider_message_id: str) -> bool:
    result = await db.execute(
        select(SmsConsent.id).where(SmsConsent.provider_message_id == provider_message_id),
    )
    return result.scalar_one_or_none() is not None


async def list_by_provider_message_ids(
    db: AsyncSession, provider_message_ids: Collection[str],
) -> list[SmsConsent]:
    """For the E2E helpers only (``app/test_helpers/sms_consent_seed.py``)."""
    if not provider_message_ids:
        return []
    result = await db.execute(
        select(SmsConsent).where(SmsConsent.provider_message_id.in_(list(provider_message_ids))),
    )
    return list(result.scalars())


async def delete_by_ids(db: AsyncSession, ids: Collection[uuid.UUID]) -> int:
    """For test cleanup only (``app/test_helpers/sms_consent_seed.py``)."""
    if not ids:
        return 0
    result = await db.execute(delete(SmsConsent).where(SmsConsent.id.in_(list(ids))))
    return result.rowcount if isinstance(result, CursorResult) else 0
