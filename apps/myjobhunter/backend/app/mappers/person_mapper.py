"""Person model to API response."""
from __future__ import annotations

from datetime import date

from app.core.follow_up_rules import is_follow_up_due
from app.models.people.person import Person
from app.schemas.people.person_response import PersonResponse


def to_person_response(person: Person, today: date, *, is_first_degree: bool) -> PersonResponse:
    """``person.company`` must be loaded. ``today`` is the user's own day."""
    return PersonResponse(
        id=person.id,
        user_id=person.user_id,
        company_id=person.company_id,
        company_name=person.company.name,
        application_id=person.application_id,
        name=person.name,
        title=person.title,
        email=person.email,
        linkedin_url=person.linkedin_url,
        role=person.role,
        is_first_degree=is_first_degree,
        notes=person.notes,
        connection_note=person.connection_note,
        follow_up_message=person.follow_up_message,
        status=person.status,
        status_changed_at=person.status_changed_at,
        next_follow_up_on=person.next_follow_up_on,
        follow_up_due=is_follow_up_due(person.status, person.next_follow_up_on, today),
        created_at=person.created_at,
        updated_at=person.updated_at,
    )
