"""What an admin property reassign did to the rows it matched."""
from pydantic import BaseModel


class PropertyReassignCounts(BaseModel):
    updated: int
    skipped_split: int
    skipped_personal: int
