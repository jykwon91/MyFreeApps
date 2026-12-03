"""Tell whether an incoming text was one of Twilio's opt-out keywords.

Twilio acts on STOP and START itself: STOP blocks further texts to the
sender, START lifts the block. A receiver needs to know which one it was, to
keep its own record of the sender's choice and to explain it to whoever reads
the message, and to answer HELP when Twilio hasn't.
"""
from __future__ import annotations

from platform_shared.core.sms_constants import (
    TWILIO_HELP_KEYWORDS,
    TWILIO_START_KEYWORDS,
    TWILIO_STOP_KEYWORDS,
)
from platform_shared.services.twilio_opt_out_kind import TwilioOptOutKind

# Twilio's ``OptOutType`` values.
_BY_OPT_OUT_TYPE: dict[str, TwilioOptOutKind] = {"STOP": "stop", "START": "start", "HELP": "help"}


def classify_opt_out(body: str, opt_out_type: str | None) -> TwilioOptOutKind | None:
    """Which opt-out keyword the text was, or ``None`` for an ordinary message.

    ``OptOutType`` decides when Twilio sent it (Advanced Opt-Out, on a
    Messaging Service). A number texting on its own gets Twilio's default
    handling and no ``OptOutType``: then the whole text, in any case and with
    surrounding spaces ignored, is compared with Twilio's default STOP, START
    and HELP keywords. ``OptOutType`` means Twilio already answered the text;
    a HELP without it may have had no answer at all.
    """
    if opt_out_type:
        return _BY_OPT_OUT_TYPE.get(opt_out_type.strip().upper())
    word = body.strip().upper()
    if word in TWILIO_STOP_KEYWORDS:
        return "stop"
    if word in TWILIO_START_KEYWORDS:
        return "start"
    if word in TWILIO_HELP_KEYWORDS:
        return "help"
    return None
