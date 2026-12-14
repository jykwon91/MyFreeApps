"""Body for POST /people/{id}/draft."""
from __future__ import annotations

import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, model_validator


class OutreachDraftRequest(BaseModel):
    kind: Literal["connection_note", "follow_up"]
    # The role to write about. With neither, the person's own application is used.
    application_id: uuid.UUID | None = None
    discovered_job_id: uuid.UUID | None = None

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="after")
    def _one_role(self) -> "OutreachDraftRequest":
        if self.application_id is not None and self.discovered_job_id is not None:
            raise ValueError("Give application_id or discovered_job_id, not both")
        return self
