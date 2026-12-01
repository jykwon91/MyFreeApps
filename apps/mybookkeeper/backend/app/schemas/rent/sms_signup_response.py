"""The one answer every accepted text sign-up gets, so the page never tells whether a number was known."""
from typing import Literal

from pydantic import BaseModel


class SmsSignupResponse(BaseModel):
    status: Literal["received"] = "received"
