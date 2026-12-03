"""What the tenant's Rent reminders card says about texts; the api-client's
``TextSignupStatus`` mirrors it.

- ``signed_up``: the newest answer about the tenant (one sent through their
  link, or one for the number on their record) agreed to texts.
- ``declined``: that newest answer was a no (an unticked box, or a STOP).
- ``not_yet``: no answer yet.
"""
from typing import Literal

TextSignupStatus = Literal["signed_up", "declined", "not_yet"]
