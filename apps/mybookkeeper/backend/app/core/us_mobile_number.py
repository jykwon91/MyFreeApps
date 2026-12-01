"""Read a typed mobile number as a US/Canada (+1) number in E.164.

MyBookkeeper's texts go out from a US toll-free number to North American
numbers only, so a sign-up with any other country code is refused rather than
stored as a number nothing will ever text.
"""
from __future__ import annotations

from platform_shared.services.phone_number import to_e164

_NANP_PREFIX = "+1"
_NANP_E164_LENGTH = 12


def to_us_mobile_e164(raw: str | None) -> str | None:
    """``raw`` as ``+1XXXXXXXXXX``, or None when it isn't a +1 number."""
    e164 = to_e164(raw)
    if e164 is None or not e164.startswith(_NANP_PREFIX) or len(e164) != _NANP_E164_LENGTH:
        return None
    return e164
