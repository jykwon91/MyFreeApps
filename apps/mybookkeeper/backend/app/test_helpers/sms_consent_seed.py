"""Test-only helpers for the E2E spec of the public text sign-up page.

- Read and delete sign-ups by a unique marker in the name. Names are encrypted,
  so they're matched after decrypting, never in SQL.
- Make the caller the texting account (``SMS_SENDER_USER_ID``) for this
  process, and put the original back afterwards, so a spec can open the
  signed-in list of sign-ups.
- Reset the sign-up page's per-network limit: every E2E request comes from one IP.
"""
from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.auth import current_active_user
from app.core.config import settings
from app.core.rate_limit import sms_signup_limiter
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.rent.sms_consent import SmsConsent
from app.models.user.user import User
from app.repositories.rent import sms_consent_repo
from app.schemas.rent.sms_consent_stored import SmsConsentStored
from app.test_helpers.auth import _require_test_mode

router = APIRouter()

_MARKER_MIN_LENGTH = 8

# The value the process booted with, kept while a spec has swapped it.
_booted_sender: list[str] = []


def _with_marker(consents: list[SmsConsent], marker: str) -> list[SmsConsent]:
    return [consent for consent in consents if marker in consent.signup_name]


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
