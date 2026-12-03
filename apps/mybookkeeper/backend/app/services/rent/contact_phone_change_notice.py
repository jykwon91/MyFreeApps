"""A tenant's yes through their own sign-up link changed the number on their
record: what the landlord's email says."""
from __future__ import annotations

import uuid
from dataclasses import dataclass


@dataclass(frozen=True)
class ContactPhoneChangeNotice:
    landlord_user_id: uuid.UUID
    tenant_name: str | None
    # As it was stored (possibly typed by hand), or None when there was none.
    old_phone: str | None
    # E.164.
    new_phone: str
