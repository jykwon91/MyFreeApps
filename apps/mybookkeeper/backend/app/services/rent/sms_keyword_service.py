"""Act on the keywords tenants text to the reminder number: STOP, START and HELP.

Runs for every signed text Twilio posts to ``/sms/inbound`` from a US number
to our sending number, whether or not it answers a reminder; forwarding the
text to the landlord is ``rent_reminder_reply_service``'s.

- **STOP** (and Twilio's other opt-out words) is kept as a no in
  ``sms_consents`` (``source="text_reply"``), so the reminder gate stops texts
  to that number on our side too.
- **START** / **UNSTOP** is kept as a yes only when the number agreed on the
  sign-up page before (any yes there, even if a later answer was no: START is
  the newer choice). From a number that never agreed it is logged and dropped,
  so a text alone never turns texts on.
- **HELP** / **INFO** is answered with who is texting and how to stop
  (``sms_help_reply``). It is never stored.

Twilio, and on a toll-free number the carrier network, already answers STOP
and START and blocks or unblocks the number, so this sends nothing back for
them: a second answer would only repeat it. A HELP that arrives with
``OptOutType`` was answered by Twilio's Advanced Opt-Out, so it gets nothing
from here either.

Twilio can send a message more than once; its MessageSid is unique in
``sms_consents``, so each text is kept once. Logs name the MessageSid and the
outcome only, never the number.
"""
from __future__ import annotations

import logging
from collections.abc import Mapping

from platform_shared.services.phone_number import parse_e164
from platform_shared.services.twilio_opt_out import classify_opt_out
from platform_shared.services.twilio_webhook import parse_twilio_inbound_message
from sqlalchemy.exc import IntegrityError

from app.core.config import settings
from app.core.security import phone_lookup_hash
from app.db.session import unit_of_work
from app.mappers.sms_consent_mapper import to_text_reply_consent
from app.repositories.rent import sms_consent_repo
from app.services.rent.sms_help_reply import help_reply
from app.services.rent.sms_text_reply_outcome import TextReplyOutcome
from app.services.system import sms_service

logger = logging.getLogger(__name__)


async def handle(params: Mapping[str, str]) -> str | None:
    """Record a STOP or START, and give the answer to a HELP. ``None`` means answer nothing.

    ``params`` must already be verified as Twilio's (``rent_reminder_reply_service.verify``).
    """
    message = parse_twilio_inbound_message(params)
    sender = parse_e164(message.from_number)
    if sender is None or not sms_service.is_sending_number(message.to_number):
        return None
    kind = classify_opt_out(message.body, message.opt_out_type)
    if kind is None:
        return None
    if kind == "help":
        if message.opt_out_type is not None:
            return None
        logger.info("Answered a HELP text: sid=%s", message.message_sid)
        return help_reply(settings.frontend_url)
    if message.message_sid is None:
        logger.warning("Twilio sent a %s text without a MessageSid; not recorded", kind.upper())
        return None
    outcome = await record_text_reply(
        sender, consented=kind == "start", message_sid=message.message_sid,
    )
    logger.info("%s text: sid=%s outcome=%s", kind.upper(), message.message_sid, outcome)
    return None


async def record_text_reply(e164: str, *, consented: bool, message_sid: str) -> TextReplyOutcome:
    """Keep a STOP (``consented=False``) or START from ``e164`` (exactly E.164), once per MessageSid."""
    try:
        async with unit_of_work() as db:
            if await sms_consent_repo.exists_for_provider_message_id(db, message_sid):
                return "already_recorded"
            if consented and not await sms_consent_repo.has_web_form_yes(db, phone_lookup_hash(e164)):
                return "never_signed_up"
            await sms_consent_repo.create(
                db, to_text_reply_consent(e164=e164, consented=consented, message_sid=message_sid),
            )
    except IntegrityError:
        # The same message, sent again by Twilio, won the race to insert.
        return "already_recorded"
    return "recorded"
