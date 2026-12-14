"""Which saved people are in the user's LinkedIn connections."""
from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.company_key import company_key
from app.models.people.person import Person
from app.repositories.people import linkedin_connection_repository
from app.services.people.connection_identity import connection_key, person_key


async def first_degree_person_ids(
    db: AsyncSession, user_id: uuid.UUID, people: list[Person],
) -> set[uuid.UUID]:
    """One query for the whole list. ``person.company`` must be loaded."""
    connections = await linkedin_connection_repository.list_matching(
        db,
        user_id,
        slugs={person.linkedin_slug for person in people if person.linkedin_slug},
        keys_without_slug={
            company_key(person.company.name) for person in people if person.linkedin_slug is None
        },
    )
    known = {connection_key(connection) for connection in connections}
    return {person.id for person in people if person_key(person) in known}
