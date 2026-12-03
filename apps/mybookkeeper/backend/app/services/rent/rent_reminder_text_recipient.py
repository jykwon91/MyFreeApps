"""Where a rent reminder text may go: the tenant's E.164 number, or why nowhere.

Each refusal is a ``ReminderUndeliverable`` with the code stored on the text's
row; the email for the same reminder goes out regardless.
"""
from __future__ import annotations

from platform_shared.services.phone_number import to_e164

from app.core.rent_reminder_constants import (
    ERROR_INVALID_PHONE,
    ERROR_NO_RECIPIENT,
    ERROR_SMS_NO_CONSENT,
    ERROR_SMS_NOT_ALLOWED,
    ERROR_SMS_NOT_CONFIGURED,
)
from app.services.rent.rent_reminder_failure_code import ReminderUndeliverable
from app.services.rent.rent_reminder_outbound import ReminderOutbound
from app.services.rent.sms_consent_gate import number_has_consented
from app.services.system import sms_service


async def text_recipient(outbound: ReminderOutbound) -> str:
    """The number to text, once texts are on, the owner may text, and the number agreed to texts."""
    if not sms_service.is_configured():
        raise ReminderUndeliverable(ERROR_SMS_NOT_CONFIGURED)
    if not outbound.owner_may_text:
        raise ReminderUndeliverable(ERROR_SMS_NOT_ALLOWED)
    if not (outbound.tenant_phone or "").strip():
        raise ReminderUndeliverable(ERROR_NO_RECIPIENT)
    phone = to_e164(outbound.tenant_phone)
    if phone is None:
        raise ReminderUndeliverable(ERROR_INVALID_PHONE)
    # Checked here, right before the text goes out, so a "no" sent after the
    # reminder was planned (or after Send now was pressed) still stops it.
    if not await number_has_consented(phone):
        raise ReminderUndeliverable(ERROR_SMS_NO_CONSENT)
    return phone
