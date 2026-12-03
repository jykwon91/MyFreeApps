"""Where a rent reminder text may go: the tenant's E.164 number, or why nowhere.

Each refusal is a ``ReminderUndeliverable`` with the code stored on the text's
row; the email for the same reminder goes out regardless.
"""
from __future__ import annotations

from app.core.rent_reminder_constants import (
    ERROR_INVALID_PHONE,
    ERROR_NO_RECIPIENT,
    ERROR_SMS_NO_CONSENT,
    ERROR_SMS_NOT_ALLOWED,
    ERROR_SMS_NOT_CONFIGURED,
)
from app.services.rent.rent_reminder_failure_code import ReminderUndeliverable
from app.services.rent.rent_reminder_outbound import ReminderOutbound
from app.services.rent.sms_consent_gate import tenant_may_get_texts
from app.services.system import sms_service


async def text_recipient(outbound: ReminderOutbound) -> str:
    """The number to text, once texts are on, the owner may text, and the tenant agreed to texts."""
    if not sms_service.is_configured():
        raise ReminderUndeliverable(ERROR_SMS_NOT_CONFIGURED)
    if not outbound.owner_may_text:
        raise ReminderUndeliverable(ERROR_SMS_NOT_ALLOWED)
    recipients = outbound.recipients
    if not (recipients.phone or "").strip():
        raise ReminderUndeliverable(ERROR_NO_RECIPIENT)
    phone = recipients.sms_to
    if phone is None:
        raise ReminderUndeliverable(ERROR_INVALID_PHONE)
    # Checked here, right before the text goes out, so a "no" sent after the
    # reminder was planned (or after Send now was pressed) still stops it.
    if not await tenant_may_get_texts(applicant_id=outbound.applicant_id, e164=phone):
        raise ReminderUndeliverable(ERROR_SMS_NO_CONSENT)
    return phone
