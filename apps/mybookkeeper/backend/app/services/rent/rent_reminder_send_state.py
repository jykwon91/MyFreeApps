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
from app.models.rent.rent_reminder_plan import RentReminderPlan
from app.models.rent.rent_reminder_send import RentReminderSend
from app.repositories.rent import rent_reminder_send_repo
from app.schemas.rent.rent_reminder_possibly_sent import RentReminderPossiblySent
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
    rows: dict[ReminderTarget, RentReminderSend], targets: list[ReminderTarget],
) -> list[RentReminderPossiblySent]:
    """Failed tries that may have arrived, among the sends Send now would make.

    A switched-off channel or a removed address isn't resent, so it isn't
    warned about or asked to be confirmed either. The preview and Send now's
    check both come from here, so they always agree.
    """
    return [
        RentReminderPossiblySent(
            channel=target.channel, attempt=row.attempt, address_slot=target.address_slot,
        )
        for target, row in rows.items()
        if target in targets
        and row.status == "failed"
        and row.error_code in MAY_STILL_ARRIVE_ERRORS
    ]
