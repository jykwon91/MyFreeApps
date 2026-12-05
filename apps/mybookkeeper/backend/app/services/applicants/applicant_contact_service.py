"""Service for changing an applicant's contact email, alternate email and phone.

All are PII (encrypted at rest), so the ``contact_email_changed`` /
``alternate_contact_email_changed`` / ``contact_phone_changed`` events record
only whether a value was added, changed or removed — never the value itself.

The two email addresses must differ: reminders and receipts go to both, and
the same one twice would only be sent once.

A phone change is written by the host here, and by the tenant through their
own text sign-up link (``sms_signup_link_service``); both go through
``change_contact_phone`` so the stored form and the event are the same. A
change by the host also stops the tenant's live sign-up links working, so a
link sent for the old number can't change the new one back.
"""
from __future__ import annotations

import datetime as _dt
import uuid

from platform_shared.services.phone_number import to_e164
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.applicant_constants import (
    SAME_AS_ALTERNATE_EMAIL_MESSAGE,
    SAME_AS_CONTACT_EMAIL_MESSAGE,
)
from app.core.email_addresses import same_email_address
from app.core.sms_signup_link_constants import CONTACT_PHONE_CHANGED_EVENT
from app.db.session import unit_of_work
from app.models.applicants.applicant import Applicant
from app.repositories.applicants import (
    applicant_contact_repo,
    applicant_event_repo,
    applicant_lock_repo,
    applicant_repo,
)
from app.repositories.rent import sms_signup_link_repo
from app.schemas.applicants.applicant_detail_response import ApplicantDetailResponse
from app.services.applicants import applicant_service
from app.services.applicants.contact_change_kind import contact_change_kind
from app.services.applicants.duplicate_contact_email_error import DuplicateContactEmailError


async def update_contact_email(
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    applicant_id: uuid.UUID,
    contact_email: str | None,
) -> ApplicantDetailResponse:
    """Set or clear the applicant's contact email.

    Raises:
        LookupError: applicant not found for (organization_id, user_id).
        DuplicateContactEmailError: it's already their alternate email.
    """
    now = _dt.datetime.now(_dt.UTC)

    async with unit_of_work() as db:
        # Locked: the check against the other email must hold until the write.
        applicant = await applicant_lock_repo.get_for_update(
            db,
            applicant_id=applicant_id,
            organization_id=organization_id,
            user_id=user_id,
        )
        if applicant is None:
            raise LookupError(f"Applicant {applicant_id} not found")

        change = contact_change_kind(applicant.contact_email or None, contact_email)
        if change is not None:
            if same_email_address(contact_email, applicant.alternate_contact_email):
                raise DuplicateContactEmailError(SAME_AS_ALTERNATE_EMAIL_MESSAGE)
            await applicant_contact_repo.update_contact_email(
                db, applicant=applicant, contact_email=contact_email, now=now,
            )
            await applicant_event_repo.append(
                db,
                applicant_id=applicant.id,
                event_type="contact_email_changed",
                actor="host",
                occurred_at=now,
                payload={"change": change},
            )

    return await applicant_service.get_applicant(
        organization_id, user_id, applicant_id,
    )


async def update_alternate_contact_email(
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    applicant_id: uuid.UUID,
    alternate_contact_email: str | None,
) -> ApplicantDetailResponse:
    """Set or clear the applicant's alternate email.

    Raises:
        LookupError: applicant not found for (organization_id, user_id).
        DuplicateContactEmailError: it's already their contact email.
    """
    now = _dt.datetime.now(_dt.UTC)

    async with unit_of_work() as db:
        # Locked: the check against the other email must hold until the write.
        applicant = await applicant_lock_repo.get_for_update(
            db,
            applicant_id=applicant_id,
            organization_id=organization_id,
            user_id=user_id,
        )
        if applicant is None:
            raise LookupError(f"Applicant {applicant_id} not found")

        change = contact_change_kind(
            applicant.alternate_contact_email or None, alternate_contact_email,
        )
        if change is not None:
            if same_email_address(alternate_contact_email, applicant.contact_email):
                raise DuplicateContactEmailError(SAME_AS_CONTACT_EMAIL_MESSAGE)
            await applicant_contact_repo.update_alternate_contact_email(
                db, applicant=applicant,
                alternate_contact_email=alternate_contact_email, now=now,
            )
            await applicant_event_repo.append(
                db,
                applicant_id=applicant.id,
                event_type="alternate_contact_email_changed",
                actor="host",
                occurred_at=now,
                payload={"change": change},
            )

    return await applicant_service.get_applicant(
        organization_id, user_id, applicant_id,
    )


async def change_contact_phone(
    db: AsyncSession,
    *,
    applicant: Applicant,
    contact_phone: str | None,
    actor: str,
    now: _dt.datetime,
) -> str | None:
    """Store ``contact_phone`` (already E.164, or None to remove it) and record the change.

    The same number typed another way ("(713) 555-0100" on file, "+17135550100"
    now) is no change. Returns what changed (``added`` / ``changed`` /
    ``removed``), or None when nothing did.
    """
    old = applicant.contact_phone or None
    change = contact_change_kind(to_e164(old) or old, contact_phone)
    if change is None:
        return None
    await applicant_contact_repo.update_contact_phone(
        db, applicant=applicant, contact_phone=contact_phone, now=now,
    )
    await applicant_event_repo.append(
        db,
        applicant_id=applicant.id,
        event_type=CONTACT_PHONE_CHANGED_EVENT,
        actor=actor,
        occurred_at=now,
        payload={"change": change},
    )
    return change


async def update_contact_phone(
    *,
    organization_id: uuid.UUID,
    user_id: uuid.UUID,
    applicant_id: uuid.UUID,
    contact_phone: str | None,
) -> ApplicantDetailResponse:
    """Set or clear the applicant's phone, as the host typed it (already E.164).

    Raises:
        LookupError: applicant not found for (organization_id, user_id).
    """
    async with unit_of_work() as db:
        applicant = await applicant_repo.get(
            db,
            applicant_id=applicant_id,
            organization_id=organization_id,
            user_id=user_id,
        )
        if applicant is None:
            raise LookupError(f"Applicant {applicant_id} not found")
        now = _dt.datetime.now(_dt.UTC)
        # Links before the record, the order an answer through a link takes
        # them in, so the two never wait on each other.
        await sms_signup_link_repo.lock_live_for_applicant(db, applicant.id, now=now)
        changed = await change_contact_phone(
            db, applicant=applicant, contact_phone=contact_phone, actor="host", now=now,
        )
        if changed is not None:
            await sms_signup_link_repo.retire_live_for_applicant(db, applicant.id, now=now)

    return await applicant_service.get_applicant(
        organization_id, user_id, applicant_id,
    )
