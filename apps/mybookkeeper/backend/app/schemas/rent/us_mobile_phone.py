"""A typed US/Canada mobile number, read into E.164 (``+17135550100``)."""
from __future__ import annotations

from typing import Annotated

from pydantic import AfterValidator, Field

from app.core.sms_consent_constants import SMS_SIGNUP_PHONE_INPUT_MAX_LENGTH
from app.core.us_mobile_number import to_us_mobile_e164

US_MOBILE_PHONE_INVALID = "Enter a US mobile number, like (713) 555-0100."


def _us_mobile_e164(value: str) -> str:
    e164 = to_us_mobile_e164(value)
    if e164 is None:
        raise ValueError(US_MOBILE_PHONE_INVALID)
    return e164


UsMobilePhone = Annotated[
    str,
    Field(min_length=1, max_length=SMS_SIGNUP_PHONE_INPUT_MAX_LENGTH),
    AfterValidator(_us_mobile_e164),
]
