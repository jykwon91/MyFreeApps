import uuid

from pydantic import BaseModel, ConfigDict


class LinkedInTrackRequest(BaseModel):
    company_id: uuid.UUID
    application_id: uuid.UUID | None = None

    model_config = ConfigDict(extra="forbid")
