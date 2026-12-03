"""Tenants' own text sign-up links.

The landlord copies a link from the tenant's Rent reminders card and sends it.
The tenant opens it, enters a mobile number and may tick the box. Their answer
is saved against that tenant, with the same wording and checks as the open
sign-up page:

- a yes stops every one of the tenant's links working (so an older link can't
  undo it), and if the number differs from the one on the
  tenant's record, the record gets the new number (an audited change with a
  ``contact_phone_changed`` event) and the landlord gets an email with the old
  and new numbers;
- a no is saved and changes nothing else, and the link keeps working, so the
  tenant can still change their mind.

A link only works while its tenant is a current tenant: a tenancy the
landlord ended, or a tenant record that was deleted, makes it refuse.

The public side never says anything about the tenant or the landlord. An
unknown, expired or used link is refused with one error and nothing is saved:
it never becomes an answer without a tenant.
"""
from __future__ import annotations

import datetime as _dt
import html
import logging
import secrets
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.applicant_enums import TENANT_STAGE
from app.core.security import sms_signup_link_token_hash
from app.core.sms_consent_constants import SMS_CONSENT_VERSION
from app.core.sms_signup_link_constants import (
    SMS_SIGNUP_LINK_TOKEN_BYTES,
    SMS_SIGNUP_LINK_TOKEN_MAX_LENGTH,
)
from app.core.sms_signup_link_messages import (
    NO_PREVIOUS_NUMBER,
    PHONE_CHANGED_BODY_TEMPLATE,
    PHONE_CHANGED_SUBJECT_TEMPLATE,
    UNNAMED_TENANT,
)
from app.core.sms_signup_url import sms_signup_link_url
from app.db.session import AsyncSessionLocal, unit_of_work
from app.mappers.sms_consent_mapper import to_linked_sms_consent
from app.mappers.sms_signup_link_mapper import to_sms_signup_link
from app.models.applicants.applicant import Applicant
from app.models.rent.sms_signup_link import SmsSignupLink
from app.repositories.applicants import applicant_repo
from app.repositories.rent import sms_consent_repo, sms_signup_link_repo
from app.repositories.user import user_repo
from app.schemas.rent.sms_signup_link_request import SmsSignupLinkRequest
from app.schemas.rent.sms_signup_link_response import SmsSignupLinkResponse
from app.services.applicants.applicant_contact_service import change_contact_phone
from app.services.rent.contact_phone_change_notice import ContactPhoneChangeNotice
from app.services.rent.rent_reminder_service import (
    TenantNotFoundError,
    require_owner_may_text,
    require_tenant,
)
from app.services.rent.sms_signup_link_invalid_error import SmsSignupLinkInvalidError
from app.services.rent.sms_signup_version_mismatch_error import SmsSignupVersionMismatchError
from app.services.system import email_service

logger = logging.getLogger(__name__)


def _now() -> _dt.datetime:
    return _dt.datetime.now(_dt.timezone.utc)


def _token_hash(token: str) -> str:
    if not token or len(token) > SMS_SIGNUP_LINK_TOKEN_MAX_LENGTH:
        raise SmsSignupLinkInvalidError()
    return sms_signup_link_token_hash(token)


async def create_link(
    *, organization_id: uuid.UUID, user_id: uuid.UUID, applicant_id: uuid.UUID,
) -> SmsSignupLinkResponse:
    """A new link for the tenant. Only its code is stored; the token is in the URL alone.

    Raises:
        rent_reminder_service.TenantNotFoundError: no such current tenant for this landlord.
        rent_reminder_service.SmsNotAllowedError: texts to this tenant can't be sent
            from this account, so a sign-up would never lead to one.
    """
    token = secrets.token_urlsafe(SMS_SIGNUP_LINK_TOKEN_BYTES)
    async with unit_of_work() as db:
        tenant = await require_tenant(
            db, organization_id=organization_id, user_id=user_id, applicant_id=applicant_id,
        )
        if not _is_current_tenant(tenant):
            raise TenantNotFoundError(str(applicant_id))
        await require_owner_may_text(
            db, organization_id=organization_id, user_id=user_id, applicant_id=applicant_id,
        )
        link = await sms_signup_link_repo.create(
            db,
            to_sms_signup_link(
                token=token,
                organization_id=organization_id,
                user_id=user_id,
                applicant_id=applicant_id,
                now=_now(),
            ),
        )
        logger.info("Made text sign-up link %s for tenant %s", link.id, applicant_id)
    return SmsSignupLinkResponse(url=sms_signup_link_url(token), expires_at=link.expires_at)


async def check_link(token: str) -> None:
    """Whether the link still works, for the page to show its form.

    Raises:
        SmsSignupLinkInvalidError: unknown, expired, retired, or its tenant is gone.
    """
    token_hash = _token_hash(token)
    async with AsyncSessionLocal() as db:
        link = await sms_signup_link_repo.get_live_by_hash(db, token_hash, now=_now())
        if link is None or await _current_tenant(db, link) is None:
            raise SmsSignupLinkInvalidError()


def _is_current_tenant(applicant: Applicant) -> bool:
    """Still a tenant: the lease is signed and the landlord hasn't ended the
    tenancy (the same test the reminder sends use)."""
    return applicant.stage == TENANT_STAGE and applicant.tenant_ended_at is None


async def _current_tenant(db: AsyncSession, link: SmsSignupLink) -> Applicant | None:
    applicant = await applicant_repo.get(
        db,
        applicant_id=link.applicant_id,
        organization_id=link.organization_id,
        user_id=link.user_id,
    )
    if applicant is None or not _is_current_tenant(applicant):
        return None
    return applicant


async def _lock_live_link(
    db: AsyncSession, token_hash: str, *, now: _dt.datetime,
) -> SmsSignupLink | None:
    """The link with this code, with every live link of its tenant locked.

    The link is looked up again among the locked ones, so a yes through
    another of the tenant's links that finished while this waited is seen.
    """
    link = await sms_signup_link_repo.get_live_by_hash(db, token_hash, now=now)
    if link is None:
        return None
    locked = await sms_signup_link_repo.lock_live_for_applicant(db, link.applicant_id, now=now)
    return next((live for live in locked if live.id == link.id), None)


async def submit(
    token: str,
    payload: SmsSignupLinkRequest,
    *,
    client_ip: str | None,
    user_agent: str | None,
) -> ContactPhoneChangeNotice | None:
    """Save the tenant's answer. Returns what to email the landlord when a yes
    changed the number on file, else None.

    Raises:
        SmsSignupVersionMismatchError: the page showed older wording.
        SmsSignupLinkInvalidError: unknown, expired, retired, or its tenant is gone.
    """
    if payload.consent_version != SMS_CONSENT_VERSION:
        raise SmsSignupVersionMismatchError(payload.consent_version)
    token_hash = _token_hash(token)
    now = _now()
    async with unit_of_work() as db:
        link = await _lock_live_link(db, token_hash, now=now)
        tenant = await _current_tenant(db, link) if link is not None else None
        if link is None or tenant is None:
            raise SmsSignupLinkInvalidError()
        consent = await sms_consent_repo.create(
            db,
            to_linked_sms_consent(
                payload, applicant_id=tenant.id, client_ip=client_ip, user_agent=user_agent,
            ),
        )
        # Ids and choice only: never the number.
        logger.info(
            "Recorded text sign-up %s through link %s (consented=%s)",
            consent.id, link.id, consent.consented,
        )
        if not payload.consent:
            return None
        await sms_signup_link_repo.retire_live_for_applicant(db, tenant.id, now=now)
        old_phone = tenant.contact_phone or None
        changed = await change_contact_phone(
            db, applicant=tenant, contact_phone=payload.mobile_phone, actor="applicant", now=now,
        )
        if changed is None:
            return None
        return ContactPhoneChangeNotice(
            landlord_user_id=link.user_id,
            tenant_name=tenant.legal_name,
            old_phone=old_phone,
            new_phone=payload.mobile_phone,
        )


def _phone_change_email(notice: ContactPhoneChangeNotice) -> tuple[str, str]:
    tenant = (notice.tenant_name or "").strip() or UNNAMED_TENANT
    subject = PHONE_CHANGED_SUBJECT_TEMPLATE.format(tenant=tenant)
    body = PHONE_CHANGED_BODY_TEMPLATE.format(
        tenant=tenant, old=notice.old_phone or NO_PREVIOUS_NUMBER, new=notice.new_phone,
    )
    return subject, f"<p>{html.escape(body)}</p>"


async def email_landlord_phone_change(notice: ContactPhoneChangeNotice) -> bool:
    """Tell the landlord their tenant's number changed. Best effort: the change
    is already saved and shows on the tenant's page either way."""
    async with AsyncSessionLocal() as db:
        landlord = await user_repo.get_by_id(db, notice.landlord_user_id)
    if landlord is None or not landlord.email:
        logger.warning(
            "Tenant phone changed through a sign-up link, but landlord %s has no email",
            notice.landlord_user_id,
        )
        return False
    subject, body = _phone_change_email(notice)
    delivered = await email_service.send_email([landlord.email], subject, body)
    if not delivered:
        logger.warning(
            "Could not email landlord %s that a tenant's phone changed", notice.landlord_user_id,
        )
    return delivered
