"""Whether a number may be sent rent reminder texts: its newest answer said yes.

Every submission of the public sign-up page (``/sms-signup``), and every STOP
or START the number texts back (``sms_keyword_service``), is a new
``sms_consents`` row, so the newest one for a number is its current answer: a
yes after a no turns texts on, a no after a yes turns them off, and a number
that never signed up gets no texts. A START is only recorded for a number that
agreed on the sign-up page before, so it never turns texts on by itself.
Numbers are matched by their keyed lookup code, so the same number typed
differently on the tenant's record and on the sign-up page still matches once
both are E.164.

Twilio enforces STOP too: it refuses texts to a number that sent STOP,
whatever this says.
"""
from __future__ import annotations

from app.core.security import phone_lookup_hash
from app.db.session import AsyncSessionLocal
from app.repositories.rent import sms_consent_repo


async def number_has_consented(e164: str) -> bool:
    """Whether the newest answer for ``e164`` (exactly E.164) agreed to texts."""
    async with AsyncSessionLocal() as db:
        choice = await sms_consent_repo.newest_choice_for_phone_hash(db, phone_lookup_hash(e164))
    return choice is True
