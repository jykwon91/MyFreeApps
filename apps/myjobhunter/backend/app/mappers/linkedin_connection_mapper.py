"""LinkedInConnection model to API response."""
from __future__ import annotations

import uuid

from app.models.people.linkedin_connection import LinkedInConnection
from app.schemas.people.linkedin_connection_response import LinkedInConnectionResponse


def to_linkedin_connection_response(
    connection: LinkedInConnection, person_id: uuid.UUID | None,
) -> LinkedInConnectionResponse:
    return LinkedInConnectionResponse(
        id=connection.id,
        first_name=connection.first_name,
        last_name=connection.last_name,
        profile_url=connection.profile_url,
        company=connection.company_raw,
        position=connection.position,
        connected_on=connection.connected_on,
        person_id=person_id,
    )
