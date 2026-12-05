"""A failed try that may still have reached the tenant, as the operator saw it."""
from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from app.core.rent_reminder_address_slot import RentReminderAddressSlot
from app.core.rent_reminder_channel import RentReminderChannel
from app.core.rent_reminder_enums import RENT_REMINDER_ADDRESS_SLOT_PRIMARY


class RentReminderPossiblySent(BaseModel):
    model_config = ConfigDict(frozen=True)

    channel: RentReminderChannel
    # The tries behind this warning, counted (the row's try number unless the
    # address has been on two rows). Send now compares it with what the operator
    # was shown, so a confirmation never covers a newer try they haven't seen.
    attempt: int = Field(ge=1)
    # An app from before alternate addresses doesn't send this back.
    address_slot: RentReminderAddressSlot = RENT_REMINDER_ADDRESS_SLOT_PRIMARY
