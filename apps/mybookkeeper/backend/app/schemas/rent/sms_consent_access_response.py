"""Whether the signed-in account may open the list of text sign-ups."""
from pydantic import BaseModel


class SmsConsentAccessResponse(BaseModel):
    can_view: bool
