"""What opening a tenant's sign-up link learns: only that it still works.

Nothing about the tenant or the landlord is sent to whoever holds the link.
"""
from typing import Literal

from pydantic import BaseModel


class SmsSignupLinkCheckResponse(BaseModel):
    status: Literal["valid"] = "valid"
