import datetime as _dt
import uuid

from pydantic import BaseModel


class LinkedInConnectionResponse(BaseModel):
    id: uuid.UUID
    first_name: str
    last_name: str
    profile_url: str | None
    company: str
    position: str
    connected_on: _dt.date | None
    # The saved person for this connection; NULL until they're tracked.
    person_id: uuid.UUID | None
