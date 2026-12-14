from datetime import datetime

from pydantic import BaseModel


class LinkedInSummaryResponse(BaseModel):
    count: int
    # NULL when nothing is imported.
    imported_at: datetime | None
