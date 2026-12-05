"""Push claimed rent reminders out and record how each went.

An email goes to one of the tenant's addresses with ``Reply-To`` set to the
operator. A text goes from the operator's Twilio number to the number
``rent_reminder_text_recipient`` allows. A send that fails is marked on its row
and the operator is emailed once.
"""
from __future__ import annotations

import asyncio
import logging

from app.core.rent_reminder_constants import (
    ERROR_NO_RECIPIENT,
    ERROR_UNEXPECTED,
    MAY_STILL_ARRIVE_ERRORS,
    SMS_OPT_OUT_SUFFIX,
)
from app.core.rent_reminder_enums import RENT_REMINDER_CHANNEL_EMAIL
from app.core.rent_reminder_request_id import format_reminder_request_id
from app.db.session import unit_of_work
from app.repositories.rent import rent_reminder_send_repo
from app.schemas.rent.rent_reminder_send_response import RentReminderSendResponse
from app.services.rent import rent_reminder_alert_service as alerts
from app.services.rent.rent_reminder_failure_code import ReminderUndeliverable, failure_code
from app.services.rent.rent_reminder_outbound import ReminderOutbound
from app.services.rent.rent_reminder_text_recipient import text_recipient
from app.services.system import email_service, sms_service

logger = logging.getLogger(__name__)


async def _send(outbound: ReminderOutbound) -> str | None:
    """Push one reminder out. Returns the Twilio Message SID for SMS, else ``None``."""
    recipients = outbound.recipients
    if outbound.channel == RENT_REMINDER_CHANNEL_EMAIL:
        recipient = recipients.email_for(outbound.address_slot)
        if not recipient:
            raise ReminderUndeliverable(ERROR_NO_RECIPIENT)
        await email_service.send_email_or_raise(
            [recipient],
            outbound.subject,
            alerts.email_html(outbound.body),
            reply_to=outbound.operator_email,
        )
        return None
    phone = await text_recipient(outbound)
    return await asyncio.to_thread(
        sms_service.send_or_raise,
        phone,
        outbound.body + SMS_OPT_OUT_SUFFIX,
        request_id=format_reminder_request_id(outbound.send_id, outbound.attempt),
    )


async def deliver(outbound: ReminderOutbound) -> RentReminderSendResponse:
    """Send a claimed row and record the outcome. Never raises on send failure."""
    provider_id: str | None = None
    error_code: str | None = None
    try:
        provider_id = await _send(outbound)
    except Exception as exc:  # noqa: BLE001 — every failure is recorded on the row + alerted
        error_code = failure_code(exc)
        if error_code == ERROR_UNEXPECTED:
            logger.exception("Rent reminder %s crashed while sending", outbound.send_id)
        elif error_code in MAY_STILL_ARRIVE_ERRORS:
            logger.warning(
                "Rent reminder not confirmed, it may have gone out: send_id=%s channel=%s code=%s",
                outbound.send_id, outbound.channel, error_code,
            )
        else:
            logger.warning(
                "Rent reminder not sent: send_id=%s channel=%s code=%s",
                outbound.send_id, outbound.channel, error_code,
            )

    async with unit_of_work() as db:
        row = await rent_reminder_send_repo.get(db, send_id=outbound.send_id)
        if row is None:  # pragma: no cover — the claim committed this row
            raise LookupError(str(outbound.send_id))
        # Each write only applies to this try while it is still queued:
        # Twilio's callback, the watchdog or a retry may have settled it first,
        # and their news is kept (no alert, no "may have been sent").
        if error_code is not None:
            recorded = await rent_reminder_send_repo.mark_failed(
                db, row=row, error_code=error_code,
                seen_status="queued", seen_attempt=outbound.attempt,
            )
        elif outbound.channel == RENT_REMINDER_CHANNEL_EMAIL:
            recorded = await rent_reminder_send_repo.mark_sent(
                db, row=row, attempt=outbound.attempt,
            )
        else:
            recorded = await rent_reminder_send_repo.mark_sent_to_provider(
                db, row=row, attempt=outbound.attempt, provider_message_id=provider_id or "",
            )
            if not recorded and provider_id:
                # Twilio's callback got there first. Its status stands, but
                # when Twilio took the text, and as which message, is ours to
                # record.
                await rent_reminder_send_repo.record_handoff(
                    db, row=row, attempt=outbound.attempt, provider_message_id=provider_id,
                )
        if not recorded:
            logger.info(
                "Rent reminder try already settled elsewhere: send_id=%s attempt=%s "
                "row_attempt=%s status=%s",
                outbound.send_id, outbound.attempt, row.attempt, row.status,
            )
        response = RentReminderSendResponse.model_validate(row)

    if error_code is not None and recorded:
        # Other channels are still waiting to go out, so a failed alert can't
        # be allowed to stop them.
        try:
            await alerts.alert_operator(outbound.send_id, outbound.attempt)
        except Exception:
            logger.exception("Couldn't alert the operator about reminder %s", outbound.send_id)
    return response


async def deliver_all(outbounds: list[ReminderOutbound]) -> list[RentReminderSendResponse]:
    """Deliver every claimed send, each on its own.

    One whose outcome can't be recorded doesn't stop the others; its row stays
    ``queued`` for the watchdog, and the first such error is raised at the end.
    """
    results: list[RentReminderSendResponse] = []
    first_error: Exception | None = None
    for outbound in outbounds:
        try:
            results.append(await deliver(outbound))
        except Exception as exc:  # noqa: BLE001 — re-raised once the rest have gone
            logger.exception("Couldn't record the outcome of rent reminder %s", outbound.send_id)
            first_error = first_error or exc
    if first_error is not None:
        raise first_error
    return results
