"""Whether a tenant may be sent rent reminder texts, and what their card says.

One decision answers both, so the card never says "Signed up" while texts are
held back, or "Declined" while they still go out.

Every answer is a new ``sms_consents`` row: each submission of the open
sign-up page (``/sms-signup``) or of the tenant's own link, and every STOP or
START the number texts back (``sms_keyword_service``). A START is only
recorded for a number that agreed on the sign-up page before, so it never
turns texts on by itself. Numbers are matched by their keyed lookup code, so
the same number typed differently on the tenant's record and on a sign-up
page still matches once both are E.164.

Texts go to the number on the tenant's record when:

- the newest answer for that number agreed, and
- no "no" came through the tenant's own link after it. A tenant who says no
  through their link has said no, whichever number they typed.

The card says:

- ``signed_up`` when texts go;
- ``declined`` when a no holds them back: the number's newest answer, a later
  no through the tenant's link, or, when the number has never answered, the
  newest answer through their link;
- ``not_yet`` otherwise (no usable number, or nothing answered yet).

Twilio enforces STOP too: it refuses texts to a number that sent STOP,
whatever this says.
"""
from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import phone_lookup_hash
from app.core.text_signup_status import TextSignupStatus
from app.db.session import AsyncSessionLocal
from app.repositories.rent import sms_consent_repo


async def text_signup_status(
    db: AsyncSession, *, applicant_id: uuid.UUID, e164: str | None,
) -> TextSignupStatus:
    """The tenant's answer about texts, for the number on their record (E.164, or None)."""
    number_answer = None
    if e164 is not None:
        number_answer = await sms_consent_repo.newest_for_phone_hash(db, phone_lookup_hash(e164))
    if number_answer is not None:
        if not number_answer.consented:
            return "declined"
        if await sms_consent_repo.has_linked_no_after(
            db, applicant_id=applicant_id, after=number_answer,
        ):
            return "declined"
        return "signed_up"
    if await sms_consent_repo.newest_linked_choice(db, applicant_id) is False:
        return "declined"
    return "not_yet"


async def tenant_may_get_texts(*, applicant_id: uuid.UUID, e164: str) -> bool:
    """Whether a text may go to ``e164`` (the number on the tenant's record) now."""
    async with AsyncSessionLocal() as db:
        status = await text_signup_status(db, applicant_id=applicant_id, e164=e164)
    return status == "signed_up"
