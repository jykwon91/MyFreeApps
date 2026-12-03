"""What the tenant's Rent reminders card says about texts; the api-client's
``TextSignupStatus`` mirrors it. ``sms_consent_gate`` decides it, with the
same decision that lets a text go or holds it back.

- ``signed_up``: texts go to the number on the tenant's record.
- ``declined``: a no holds them back (an unticked box, or a STOP).
- ``not_yet``: no answer yet for that number or through the tenant's link.
"""
from typing import Literal

TextSignupStatus = Literal["signed_up", "declined", "not_yet"]
