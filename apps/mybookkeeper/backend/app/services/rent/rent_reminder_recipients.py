"""Where one tenant's rent reminder goes, worked out once per send."""
from __future__ import annotations

from dataclasses import dataclass

from platform_shared.services.phone_number import to_e164

from app.core.email_addresses import same_email_address
from app.core.rent_reminder_address_slot import RentReminderAddressSlot
from app.core.rent_reminder_channel import RentReminderChannel
from app.core.rent_reminder_enums import (
    RENT_REMINDER_ADDRESS_SLOT_ALTERNATE,
    RENT_REMINDER_ADDRESS_SLOT_PRIMARY,
    RENT_REMINDER_CHANNEL_EMAIL,
    RENT_REMINDER_CHANNEL_SMS,
)
from app.core.security import phone_lookup_hash, reminder_email_lookup_hash
from app.services.rent.rent_reminder_target import ReminderTarget


@dataclass(frozen=True)
class ReminderRecipients:
    """The tenant's addresses as on file, and the number a text goes to.

    ``sms_to`` is the number as texted (E.164), or ``None`` when there is no
    number or it can't be texted. ``phone_hash`` is its lookup code, stored on
    the text's row so the tenant's reply can be matched to it. Both come from
    the same ``to_e164`` result, so the stored code is always the code of the
    number that was texted.
    """

    email: str | None
    alternate_email: str | None
    phone: str | None
    sms_to: str | None
    phone_hash: str | None

    @classmethod
    def for_tenant(
        cls, *, email: str | None, alternate_email: str | None, phone: str | None,
    ) -> ReminderRecipients:
        sms_to = to_e164(phone)
        phone_hash = None
        if sms_to is not None:
            phone_hash = phone_lookup_hash(sms_to)
        return cls(
            email=email, alternate_email=alternate_email, phone=phone,
            sms_to=sms_to, phone_hash=phone_hash,
        )

    def email_for(self, slot: RentReminderAddressSlot) -> str:
        """The address in ``slot``, or ``""`` when there's none."""
        address = self.alternate_email if slot == RENT_REMINDER_ADDRESS_SLOT_ALTERNATE else self.email
        return (address or "").strip()

    def email_slots(self) -> list[RentReminderAddressSlot]:
        """The slots an email reminder goes to: each address on file, once.

        With no address at all this is still the primary slot, so the reminder
        is recorded as having nobody to go to.
        """
        slots: list[RentReminderAddressSlot] = []
        if self.email_for(RENT_REMINDER_ADDRESS_SLOT_PRIMARY):
            slots.append(RENT_REMINDER_ADDRESS_SLOT_PRIMARY)
        alternate = self.email_for(RENT_REMINDER_ADDRESS_SLOT_ALTERNATE)
        if alternate and not same_email_address(self.email, alternate):
            slots.append(RENT_REMINDER_ADDRESS_SLOT_ALTERNATE)
        return slots or [RENT_REMINDER_ADDRESS_SLOT_PRIMARY]

    def targets(self, channels: list[RentReminderChannel]) -> list[ReminderTarget]:
        """Every send one reminder on ``channels`` is made of."""
        targets: list[ReminderTarget] = []
        for channel in channels:
            if channel == RENT_REMINDER_CHANNEL_EMAIL:
                targets.extend(ReminderTarget(channel, slot) for slot in self.email_slots())
            else:
                targets.append(ReminderTarget(channel, RENT_REMINDER_ADDRESS_SLOT_PRIMARY))
        return targets

    def email_hash_for(self, target: ReminderTarget) -> str | None:
        """The lookup code to store on ``target``'s row. Only an email with an address has one."""
        if target.channel != RENT_REMINDER_CHANNEL_EMAIL:
            return None
        address = self.email_for(target.address_slot)
        if not address:
            return None
        return reminder_email_lookup_hash(address)

    def phone_hash_for(self, channel: str) -> str | None:
        """The lookup code to store on ``channel``'s row. Only a text has one."""
        if channel != RENT_REMINDER_CHANNEL_SMS:
            return None
        return self.phone_hash
