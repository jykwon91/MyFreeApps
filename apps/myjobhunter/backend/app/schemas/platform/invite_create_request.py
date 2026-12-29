"""Request body for ``POST /admin/invites``."""
from __future__ import annotations

from platform_shared.schemas.registration_email import RegistrationEmail
from pydantic import BaseModel


class InviteCreateRequest(BaseModel):
    # An invitee on a throwaway inbox couldn't register, so the invite would be a dead end.
    email: RegistrationEmail
