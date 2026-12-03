"""Test-only helpers for the E2E spec of the public text sign-up page.

- Read and delete sign-ups by a unique marker in the name. Names are encrypted,
  so they're matched after decrypting, never in SQL.
- Record a STOP or START as if texted, through the same service the Twilio
  webhook uses once the signature checks out, and read or delete those rows
  by MessageSid (a text reply has no name).
- Make the caller the texting account (``SMS_SENDER_USER_ID``) for this
  process, and put the original back afterwards, so a spec can open the
  signed-in list of sign-ups.
- Read and delete the answers sent through one tenant's own sign-up link, and
  that tenant's links, by the tenant's id. The answers outlive the tenant, so
  a spec deletes them before deleting the tenant.
- Reset the sign-up page's per-network limits: every E2E request comes from one IP.
"""
import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from platform_shared.services.phone_number import parse_e164

from app.core.auth import current_active_user
from app.core.config import settings
from app.core.rate_limit import sms_signup_limiter, sms_signup_link_check_limiter
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.rent.sms_consent import SmsConsent
from app.models.user.user import User
from app.repositories.rent import sms_consent_repo, sms_signup_link_repo
from app.schemas.rent.sms_consent_stored import SmsConsentStored
from app.schemas.rent.sms_text_reply_seed_request import SmsTextReplySeedRequest
from app.schemas.rent.sms_text_reply_seed_response import SmsTextReplySeedResponse
from app.services.rent import sms_keyword_service
from app.test_helpers.auth import _require_test_mode

router = APIRouter()

_MARKER_MIN_LENGTH = 8

# The value the process booted with, kept while a spec has swapped it.
_booted_sender: list[str] = []


def _with_marker(consents: list[SmsConsent], marker: str) -> list[SmsConsent]:
    return [
        consent for consent in consents
        if consent.signup_name is not None and marker in consent.signup_name
    ]


@router.get("/test/sms-consents", response_model=list[SmsConsentStored])
async def list_sms_consents(
    name_contains: str = Query(min_length=_MARKER_MIN_LENGTH),
) -> list[SmsConsentStored]:
    _require_test_mode()
    async with AsyncSessionLocal() as db:
        consents = _with_marker(await sms_consent_repo.list_newest_first(db), name_contains)
    return [SmsConsentStored.model_validate(consent) for consent in consents]


@router.delete("/test/sms-consents", status_code=204)
async def delete_sms_consents(
    name_contains: str = Query(min_length=_MARKER_MIN_LENGTH),
) -> None:
    """404 when nothing matched, so a cleanup that misses its rows fails instead of passing silently."""
    _require_test_mode()
    async with unit_of_work() as db:
        matched = _with_marker(await sms_consent_repo.list_newest_first(db), name_contains)
        deleted = await sms_consent_repo.delete_by_ids(db, [consent.id for consent in matched])
    if not deleted:
        raise HTTPException(status_code=404, detail="No text sign-ups matched")


@router.post("/test/sms-consents/text-reply", response_model=SmsTextReplySeedResponse)
async def record_text_reply(payload: SmsTextReplySeedRequest) -> SmsTextReplySeedResponse:
    _require_test_mode()
    phone = parse_e164(payload.phone)
    if phone is None:
        raise HTTPException(status_code=422, detail="phone must be E.164")
    outcome = await sms_keyword_service.record_text_reply(
        phone, consented=payload.keyword == "start", message_sid=payload.message_sid,
    )
    return SmsTextReplySeedResponse(outcome=outcome)


@router.get("/test/sms-consents/text-reply", response_model=list[SmsConsentStored])
async def list_text_replies(message_sid: list[str] = Query(min_length=1)) -> list[SmsConsentStored]:
    _require_test_mode()
    async with AsyncSessionLocal() as db:
        consents = await sms_consent_repo.list_by_provider_message_ids(db, message_sid)
    return [SmsConsentStored.model_validate(consent) for consent in consents]


@router.delete("/test/sms-consents/text-reply", status_code=204)
async def delete_text_replies(message_sid: list[str] = Query(min_length=1)) -> None:
    """Deletes whichever of these MessageSids were recorded; a START that wasn't is no error."""
    _require_test_mode()
    async with unit_of_work() as db:
        matched = await sms_consent_repo.list_by_provider_message_ids(db, message_sid)
        await sms_consent_repo.delete_by_ids(db, [consent.id for consent in matched])


@router.get("/test/sms-consents/applicant/{applicant_id}", response_model=list[SmsConsentStored])
async def list_linked_sms_consents(applicant_id: uuid.UUID) -> list[SmsConsentStored]:
    _require_test_mode()
    async with AsyncSessionLocal() as db:
        consents = await sms_consent_repo.list_for_applicant(db, applicant_id)
    return [SmsConsentStored.model_validate(consent) for consent in consents]


@router.delete("/test/sms-consents/applicant/{applicant_id}", status_code=204)
async def delete_linked_sms_consents(applicant_id: uuid.UUID) -> None:
    """Deletes the tenant's linked answers and links; none recorded is no error."""
    _require_test_mode()
    async with unit_of_work() as db:
        consents = await sms_consent_repo.list_for_applicant(db, applicant_id)
        await sms_consent_repo.delete_by_ids(db, [consent.id for consent in consents])
        links = await sms_signup_link_repo.list_for_applicant(db, applicant_id)
        await sms_signup_link_repo.delete_by_ids(db, [link.id for link in links])


@router.post("/test/sms-sender", status_code=204)
async def become_sms_sender(user: User = Depends(current_active_user)) -> None:
    _require_test_mode()
    if not _booted_sender:
        _booted_sender.append(settings.sms_sender_user_id)
    settings.sms_sender_user_id = str(user.id)


@router.delete("/test/sms-sender", status_code=204)
async def restore_sms_sender() -> None:
    _require_test_mode()
    if _booted_sender:
        settings.sms_sender_user_id = _booted_sender.pop()


@router.post("/test/reset-sms-signup-limit", status_code=204)
async def reset_sms_signup_limit() -> None:
    _require_test_mode()
    sms_signup_limiter.reset()
    sms_signup_link_check_limiter.reset()
