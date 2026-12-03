"""Whether a number may be sent rent reminder texts: its newest sign-up said yes.

Every submission of the public sign-up page (``/sms-signup``) is a new
``sms_consents`` row, so the newest one for a number is its current answer: a
yes after a no turns texts on, a no after a yes turns them off, and a number
that never signed up gets no texts. Numbers are matched by their keyed lookup
code, so the same number typed differently on the tenant's record and on the
sign-up page still matches once both are E.164.

A STOP reply is Twilio's to enforce: it refuses texts to a number that sent
STOP, whatever this says.
"""
from __future__ import annotations

from app.core.security import phone_lookup_hash
from app.db.session import AsyncSessionLocal
from app.repositories.rent import sms_consent_repo


async def number_has_consented(e164: str) -> bool:
    """Whether the newest sign-up for ``e164`` (exactly E.164) agreed to texts."""
    async with AsyncSessionLocal() as db:
        choice = await sms_consent_repo.newest_choice_for_phone_hash(db, phone_lookup_hash(e164))
    return choice is True
