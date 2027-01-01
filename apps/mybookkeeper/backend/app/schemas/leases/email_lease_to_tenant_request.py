"""Request body for POST /signed-leases/{lease_id}/email-tenant.

The body is optional: omitting it (or ``attachment_ids``) emails every
emailable file, as before. A given list must name at least one file.
"""
from __future__ import annotations

import uuid

from pydantic import BaseModel, ConfigDict, Field


class EmailLeaseToTenantRequest(BaseModel):
    attachment_ids: list[uuid.UUID] | None = Field(default=None, min_length=1, max_length=50)

    model_config = ConfigDict(extra="forbid")
