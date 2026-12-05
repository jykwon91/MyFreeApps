"""One place a reminder goes: a channel, and which of the tenant's addresses."""
from __future__ import annotations

from dataclasses import dataclass

from app.core.rent_reminder_address_slot import RentReminderAddressSlot
from app.core.rent_reminder_channel import RentReminderChannel


@dataclass(frozen=True)
class ReminderTarget:
    channel: RentReminderChannel
    address_slot: RentReminderAddressSlot
