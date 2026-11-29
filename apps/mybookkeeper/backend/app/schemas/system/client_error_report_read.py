"""A stored client error report, as the E2E helpers read it back (`app/test_helpers/client_error_seed.py`)."""
from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ClientErrorReportRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID | None
    platform: str
    kind: str
    app_version: str | None
    screen: str | None
    error_code: str | None
    tags: dict[str, str]
    message: str
    stack: str | None
    occurred_at: datetime | None
    created_at: datetime
