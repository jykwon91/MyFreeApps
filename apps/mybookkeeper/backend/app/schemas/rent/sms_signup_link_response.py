"""A tenant's new text sign-up link, for the landlord to send them."""
from __future__ import annotations

import datetime as _dt

from pydantic import BaseModel


class SmsSignupLinkResponse(BaseModel):
    url: str
    expires_at: _dt.datetime
