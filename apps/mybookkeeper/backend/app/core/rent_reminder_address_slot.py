"""Which of the tenant's addresses a rent reminder goes to. ``alternate`` is
only ever an email; a text is always ``primary``. The api-client's
``RentReminderAddressSlot`` mirrors it.

The order matters: it is the order reminders are sent in, and the table's
check is written in it.
"""
from typing import Literal

RentReminderAddressSlot = Literal["primary", "alternate"]
