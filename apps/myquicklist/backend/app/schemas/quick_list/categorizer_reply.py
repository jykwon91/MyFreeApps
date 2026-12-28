"""The JSON object the categorizer asks Claude to reply with."""
import uuid

from pydantic import BaseModel, ConfigDict, Field

from app.core.consume_tag import ConsumeTag


class CategorizerReply(BaseModel):
    model_config = ConfigDict(extra="ignore")

    list_id: uuid.UUID
    confidence: float = Field(ge=0, le=1)
    consume_tag: ConsumeTag | None = None
