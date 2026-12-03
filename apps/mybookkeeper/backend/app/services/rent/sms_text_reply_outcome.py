"""What became of a STOP or START texted to the reminder number."""
from __future__ import annotations

from typing import Literal

# - recorded: a new ``sms_consents`` row was written.
# - already_recorded: Twilio sent this message before, and it was kept then.
# - never_signed_up: a START from a number that never agreed on the sign-up
#   page; nothing is written, so it gets no texts.
TextReplyOutcome = Literal["recorded", "already_recorded", "never_signed_up"]
