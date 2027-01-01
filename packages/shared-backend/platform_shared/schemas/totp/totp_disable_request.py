from pydantic import BaseModel, Field


class TotpDisableRequest(BaseModel):
    """An authenticator's 6 digits, or an 8-character recovery code."""

    code: str = Field(min_length=6, max_length=8, pattern=r"^(\d{6}|[0-9A-Fa-f]{8})$")
