"""Canonical string values for rent reminders.

String + ``CheckConstraint`` per RENTALS_PLAN.md §4.1, never SQLAlchemy
``Enum``. Referenced by the models, the migration DDL, the request schemas,
and mirrored as TypeScript unions in ``api-client/src/types/rent/``.
"""
from typing import get_args

from app.core.rent_reminder_address_slot import RentReminderAddressSlot
from app.core.rent_reminder_channel import RentReminderChannel
from platform_shared.core.sql_in_list import sql_in_list


# How often the tenant is reminded. Independent of the schedule's *obligation*
# cadence: a tenant charged monthly who pays every Sunday gets a ``weekly``
# plan whose amount is that month's charge split across its Sundays.
RENT_REMINDER_FREQUENCIES: tuple[str, ...] = ("weekly", "monthly")

RENT_REMINDER_CHANNEL_EMAIL: RentReminderChannel = "email"
RENT_REMINDER_CHANNEL_SMS: RentReminderChannel = "sms"
RENT_REMINDER_CHANNELS: tuple[RentReminderChannel, ...] = get_args(RentReminderChannel)

RENT_REMINDER_ADDRESS_SLOT_PRIMARY: RentReminderAddressSlot = "primary"
RENT_REMINDER_ADDRESS_SLOT_ALTERNATE: RentReminderAddressSlot = "alternate"
RENT_REMINDER_ADDRESS_SLOTS: tuple[RentReminderAddressSlot, ...] = get_args(RentReminderAddressSlot)
# The most sends one reminder is made of: one per channel, plus the email to
# the tenant's alternate address.
MAX_RENT_REMINDER_SENDS_PER_DUE_DATE = len(RENT_REMINDER_CHANNELS) + 1

# Lifecycle of one reminder on one channel, to one address.
#
#   queued         claimed by a tick (or "send now"), not yet handed off. A row
#                  that never leaves this state means the process died mid-send;
#                  the watchdog fails it rather than risk a duplicate.
#   sent              email accepted by SMTP / sms handed to the carrier by Twilio
#   sent_to_provider  sms accepted by Twilio, waiting for its status callback
#   delivered         sms delivery report received from the carrier
#   failed            gave up — ``error_code`` says why
RENT_REMINDER_SEND_STATUSES: tuple[str, ...] = (
    "queued",
    "sent_to_provider",
    "sent",
    "delivered",
    "failed",
)

RENT_REMINDER_EMAIL_STATUSES: tuple[str, ...] = ("queued", "sent", "failed")

# Statuses the watchdog still owes an outcome for.
RENT_REMINDER_PENDING_STATUSES: tuple[str, ...] = ("queued", "sent_to_provider")

# Text statuses that mean the reminder reached Twilio, so the tenant may be
# replying to it. A ``queued`` text never left; failed texts are judged by
# their error code (``REPLY_MATCH_FAILED_ERRORS``).
RENT_REMINDER_REPLYABLE_STATUSES: tuple[str, ...] = ("sent_to_provider", "sent", "delivered")


RENT_REMINDER_FREQUENCIES_SQL = sql_in_list(RENT_REMINDER_FREQUENCIES)
RENT_REMINDER_CHANNELS_SQL = sql_in_list(RENT_REMINDER_CHANNELS)
RENT_REMINDER_ADDRESS_SLOTS_SQL = sql_in_list(RENT_REMINDER_ADDRESS_SLOTS)
RENT_REMINDER_SEND_STATUSES_SQL = sql_in_list(RENT_REMINDER_SEND_STATUSES)
RENT_REMINDER_EMAIL_STATUSES_SQL = sql_in_list(RENT_REMINDER_EMAIL_STATUSES)
RENT_REMINDER_PENDING_STATUSES_SQL = sql_in_list(RENT_REMINDER_PENDING_STATUSES)
