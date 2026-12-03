"""Text sign-ups: the public sign-up page's endpoint, and the texting account's list.

- ``POST /sms-consents/public`` is unauthenticated (the ``/sms-signup`` page).
  It is rate limited per client network and behind Turnstile, and answers the
  same ``{"status": "received"}`` for every valid submission, so it never says
  whether a number or tenant is known. It sends nothing.
- ``GET`` / ``POST /sms-consents/public/{token}`` are the same page opened from
  a tenant's own link (``/sms-signup/<token>``): the GET says only whether the
  link still works, and the POST (same limit and Turnstile) saves the answer
  against that tenant. An unknown, expired or used link gets one 404 and
  nothing is saved. Neither answer says anything about the tenant.
- ``GET /sms-consents`` is for the one account that owns texting
  (``SMS_SENDER_USER_ID``); any other account gets a 403.
- ``GET /sms-consents/access`` says whether the signed-in account is that one,
  so the app shows its link without asking for the list.
"""
from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request

from app.core.auth import current_active_user
from app.core.rate_limit import (
    require_turnstile,
    sms_signup_limiter,
    sms_signup_link_check_limiter,
)
from app.core.request_utils import get_client_ip
from app.core.sms_consent_constants import (
    SMS_CONSENTS_NOT_ALLOWED_DETAIL,
    SMS_SIGNUP_VERSION_MISMATCH_DETAIL,
)
from app.core.sms_signup_link_constants import SMS_SIGNUP_LINK_INVALID_DETAIL
from app.models.user.user import User
from app.schemas.rent.sms_consent_access_response import SmsConsentAccessResponse
from app.schemas.rent.sms_consent_response import SmsConsentResponse
from app.schemas.rent.sms_signup_link_check_response import SmsSignupLinkCheckResponse
from app.schemas.rent.sms_signup_link_request import SmsSignupLinkRequest
from app.schemas.rent.sms_signup_request import SmsSignupRequest
from app.schemas.rent.sms_signup_response import SmsSignupResponse
from app.services.rent import sms_consent_service, sms_signup_link_service
from app.services.rent.sms_consent_access import may_view_sms_consents
from app.services.rent.sms_consents_not_allowed_error import SmsConsentsNotAllowedError
from app.services.rent.sms_signup_link_invalid_error import SmsSignupLinkInvalidError
from app.services.rent.sms_signup_version_mismatch_error import SmsSignupVersionMismatchError

router = APIRouter(prefix="/sms-consents", tags=["sms-consents"])


async def _check_sms_signup_rate_limit(request: Request) -> None:
    sms_signup_limiter.check(request)


async def _check_sms_signup_link_rate_limit(request: Request) -> None:
    sms_signup_link_check_limiter.check(request)


@router.post(
    "/public",
    response_model=SmsSignupResponse,
    dependencies=[Depends(_check_sms_signup_rate_limit), Depends(require_turnstile)],
)
async def submit_sms_signup(payload: SmsSignupRequest, request: Request) -> SmsSignupResponse:
    try:
        await sms_consent_service.record_signup(
            payload,
            client_ip=get_client_ip(request),
            user_agent=request.headers.get("User-Agent"),
        )
    except SmsSignupVersionMismatchError as exc:
        raise HTTPException(status_code=409, detail=SMS_SIGNUP_VERSION_MISMATCH_DETAIL) from exc
    return SmsSignupResponse()


@router.get(
    "/public/{token}",
    response_model=SmsSignupLinkCheckResponse,
    dependencies=[Depends(_check_sms_signup_link_rate_limit)],
)
async def check_sms_signup_link(token: str) -> SmsSignupLinkCheckResponse:
    try:
        await sms_signup_link_service.check_link(token)
    except SmsSignupLinkInvalidError as exc:
        raise HTTPException(status_code=404, detail=SMS_SIGNUP_LINK_INVALID_DETAIL) from exc
    return SmsSignupLinkCheckResponse()


@router.post(
    "/public/{token}",
    response_model=SmsSignupResponse,
    dependencies=[Depends(_check_sms_signup_rate_limit), Depends(require_turnstile)],
)
async def submit_linked_sms_signup(
    token: str,
    payload: SmsSignupLinkRequest,
    request: Request,
    background_tasks: BackgroundTasks,
) -> SmsSignupResponse:
    try:
        notice = await sms_signup_link_service.submit(
            token,
            payload,
            client_ip=get_client_ip(request),
            user_agent=request.headers.get("User-Agent"),
        )
    except SmsSignupVersionMismatchError as exc:
        raise HTTPException(status_code=409, detail=SMS_SIGNUP_VERSION_MISMATCH_DETAIL) from exc
    except SmsSignupLinkInvalidError as exc:
        raise HTTPException(status_code=404, detail=SMS_SIGNUP_LINK_INVALID_DETAIL) from exc
    if notice is not None:
        background_tasks.add_task(sms_signup_link_service.email_landlord_phone_change, notice)
    return SmsSignupResponse()


@router.get("/access", response_model=SmsConsentAccessResponse)
async def get_sms_consent_access(user: User = Depends(current_active_user)) -> SmsConsentAccessResponse:
    return SmsConsentAccessResponse(can_view=may_view_sms_consents(user.id))


@router.get("", response_model=list[SmsConsentResponse])
async def list_sms_consents(user: User = Depends(current_active_user)) -> list[SmsConsentResponse]:
    try:
        consents = await sms_consent_service.list_for_viewer(user.id)
    except SmsConsentsNotAllowedError as exc:
        raise HTTPException(status_code=403, detail=SMS_CONSENTS_NOT_ALLOWED_DETAIL) from exc
    return [SmsConsentResponse.model_validate(consent) for consent in consents]
