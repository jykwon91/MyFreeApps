"""Record public text sign-ups, and show them to the account that owns texting.

Recording only inserts. It never looks a number up, never says whether a
number or tenant is known, and never sends anything: no text and no email go
to the submitted number, or anywhere else.
"""
from __future__ import annotations

import logging
import uuid

from app.core.sms_consent_constants import SMS_CONSENT_VERSION
from app.db.session import AsyncSessionLocal, unit_of_work
from app.mappers.sms_consent_mapper import to_sms_consent
from app.models.rent.sms_consent import SmsConsent
from app.repositories.rent import sms_consent_repo
from app.schemas.rent.sms_signup_request import SmsSignupRequest
from app.services.rent.sms_consent_access import may_view_sms_consents
from app.services.rent.sms_consents_not_allowed_error import SmsConsentsNotAllowedError
from app.services.rent.sms_signup_version_mismatch_error import SmsSignupVersionMismatchError

logger = logging.getLogger(__name__)


async def record_signup(
    payload: SmsSignupRequest, *, client_ip: str | None, user_agent: str | None,
) -> None:
    if payload.consent_version != SMS_CONSENT_VERSION:
        raise SmsSignupVersionMismatchError(payload.consent_version)
    async with unit_of_work() as db:
        consent = await sms_consent_repo.create(
            db, to_sms_consent(payload, client_ip=client_ip, user_agent=user_agent),
        )
        # Id and choice only: never the name or number.
        logger.info("Recorded text sign-up %s (consented=%s)", consent.id, consent.consented)


async def list_for_viewer(user_id: uuid.UUID) -> list[SmsConsent]:
    if not may_view_sms_consents(user_id):
        raise SmsConsentsNotAllowedError()
    async with AsyncSessionLocal() as db:
        return await sms_consent_repo.list_newest_first(db)
