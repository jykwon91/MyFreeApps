"""Where a text sign-up record came from. ``SMS_CONSENT_SOURCES`` is read from it,
and the api-client's ``SmsConsentSource`` mirrors it.

- ``web_form``: the public sign-up page (``/sms-signup``), a yes or a no.
- ``text_reply``: a STOP (a no) or START (a yes) the tenant texted to the
  reminder number, passed on by Twilio's incoming-message webhook.
"""
from typing import Literal

SmsConsentSource = Literal["web_form", "text_reply"]
