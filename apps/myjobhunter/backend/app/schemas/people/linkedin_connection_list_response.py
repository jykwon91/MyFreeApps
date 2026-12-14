from pydantic import BaseModel

from app.schemas.people.linkedin_connection_response import LinkedInConnectionResponse


class LinkedInConnectionListResponse(BaseModel):
    items: list[LinkedInConnectionResponse]
    total: int
