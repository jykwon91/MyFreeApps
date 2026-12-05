"""What has happened so far to one reminder (one plan, one due date)."""
from __future__ import annotations

import datetime as _dt
import uuid

from app.core.rent_reminder_channel import RentReminderChannel
from app.core.rent_reminder_constants import MAY_STILL_ARRIVE_ERRORS
from app.core.rent_reminder_enums import (
    RENT_REMINDER_ADDRESS_SLOTS,
    RENT_REMINDER_CHANNEL_EMAIL,
    RENT_REMINDER_CHANNEL_SMS,
    RENT_REMINDER_CHANNELS,
)
from app.core.rent_reminder_unsure_emails import may_have_reached
from app.models.rent.rent_reminder_plan import RentReminderPlan
from app.models.rent.rent_reminder_send import RentReminderSend
from app.repositories.rent import rent_reminder_send_repo
from app.schemas.rent.rent_reminder_possibly_sent import RentReminderPossiblySent
from app.services.rent.rent_reminder_recipients import ReminderRecipients
from app.services.rent.rent_reminder_target import ReminderTarget


def enabled_channels(plan: RentReminderPlan) -> list[RentReminderChannel]:
    switches = (
        (RENT_REMINDER_CHANNEL_EMAIL, plan.email_enabled),
        (RENT_REMINDER_CHANNEL_SMS, plan.sms_enabled),
    )
    return [channel for channel, enabled in switches if enabled]


async def existing_rows(
    db, *, plan_id: uuid.UUID, due_date: _dt.date,
) -> dict[ReminderTarget, RentReminderSend]:
    """Send rows already recorded for this due date, in channel then address order."""
    rows: dict[ReminderTarget, RentReminderSend] = {}
    for channel in RENT_REMINDER_CHANNELS:
        for slot in RENT_REMINDER_ADDRESS_SLOTS:
            row = await rent_reminder_send_repo.get_by_key(
                db, plan_id=plan_id, due_date=due_date, channel=channel, address_slot=slot,
            )
            if row is not None:
                rows[ReminderTarget(channel, slot)] = row
    return rows


def sent_channels(rows: dict[ReminderTarget, RentReminderSend]) -> list[RentReminderChannel]:
    """Channels with a send that went out or is in flight, each once. A failed
    send stays retryable, so it doesn't count."""
    return list(dict.fromkeys(target.channel for target, row in rows.items() if row.status != "failed"))


def possibly_sent(
    rows: dict[ReminderTarget, RentReminderSend],
    recipients: ReminderRecipients,
    channels: list[RentReminderChannel],
) -> list[RentReminderPossiblySent]:
    """The sends a reminder on ``channels`` would make that may already have arrived.

    An email is judged by its address, whichever field held it when it was
    tried, and is named for the field holding it now. A switched-off channel or
    a removed address isn't resent, so it isn't warned about or asked to be
    confirmed either. The preview, Send now and the scheduled run all ask here.

    ``attempt`` is the tries on every row that bears on the send, added up: it
    grows with any newer one, so an older confirmation stops matching.
    """
    found: list[RentReminderPossiblySent] = []
    for target in recipients.targets(channels):
        attempts = sum(row.attempt for row in _unsure_rows(rows, recipients, target))
        if attempts:
            found.append(RentReminderPossiblySent(
                channel=target.channel, attempt=attempts, address_slot=target.address_slot,
            ))
    return found


def _unsure_rows(
    rows: dict[ReminderTarget, RentReminderSend],
    recipients: ReminderRecipients,
    target: ReminderTarget,
) -> list[RentReminderSend]:
    """The failed rows that may already have delivered ``target``."""
    if target.channel != RENT_REMINDER_CHANNEL_EMAIL:
        row = rows.get(target)
        if row is not None and row.status == "failed" and row.error_code in MAY_STILL_ARRIVE_ERRORS:
            return [row]
        return []
    email_hash = recipients.email_hash_for(target)
    if email_hash is None:
        return []
    return [
        row for key, row in rows.items()
        if key.channel == RENT_REMINDER_CHANNEL_EMAIL
        and may_have_reached(
            status=row.status,
            error_code=row.error_code,
            recipient_email_hash=row.recipient_email_hash,
            earlier_unsure_email_hashes=row.earlier_unsure_email_hashes,
            email_hash=email_hash,
        )
    ]
