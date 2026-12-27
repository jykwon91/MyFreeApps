"""What an admin property reassign did to the rows it matched."""
import uuid

from pydantic import BaseModel, Field


class PropertyReassignCounts(BaseModel):
    updated: int
    skipped_split: int
    skipped_personal: int
    # The rows it updated, for the caller to follow up on; not part of the response.
    updated_ids: list[uuid.UUID] = Field(default_factory=list, exclude=True)
