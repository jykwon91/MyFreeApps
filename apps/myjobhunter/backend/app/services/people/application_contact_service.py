"""The older per-application contact writes, on top of ``people``.

Only installed phone builds call these (see ``app/api/application_contacts_legacy.py``).
"""
from __future__ import annotations

import uuid

from sqlalchemy.exc import IntegrityError

from platform_shared.db.violated_constraint import violated_constraint_name

from app.core.linkedin_profile import parse_linkedin_profile
from app.db.session import unit_of_work
from app.models.people.person import PERSON_LINKEDIN_UNIQUE_NAME, Person
from app.repositories.application import application_repository
from app.repositories.people import person_repository
from app.schemas.application.application_contact_create_request import ApplicationContactCreateRequest


async def create_application_contact(
    user_id: uuid.UUID,
    application_id: uuid.UUID,
    request: ApplicationContactCreateRequest,
) -> Person | None:
    """Save a person against an application. ``None`` if it isn't the caller's."""
    profile = parse_linkedin_profile(request.linkedin_url or "")
    slug = profile.slug if profile else None
    try:
        return await _save_contact(user_id, application_id, request, slug)
    except IntegrityError as exc:
        if violated_constraint_name(exc) != PERSON_LINKEDIN_UNIQUE_NAME:
            raise
    # Another save claimed the profile first, which makes this one a repeat.
    return await _save_contact(user_id, application_id, request, None)


async def _save_contact(
    user_id: uuid.UUID,
    application_id: uuid.UUID,
    request: ApplicationContactCreateRequest,
    slug: str | None,
) -> Person | None:
    async with unit_of_work() as db:
        application = await application_repository.get_by_id(db, application_id, user_id)
        if application is None:
            return None
        # These builds let one person be added to each application and can't
        # open an existing one, so a repeat is kept without claiming the slug.
        if slug and await person_repository.get_by_linkedin_slug(db, slug, user_id):
            slug = None
        person = await person_repository.create(
            db,
            Person(
                user_id=user_id,
                company_id=application.company_id,
                application_id=application_id,
                name=request.name,
                email=str(request.email) if request.email is not None else None,
                linkedin_url=request.linkedin_url,
                linkedin_slug=slug,
                role=request.role,
                notes=request.notes,
            ),
        )
    return person


async def delete_application_contact(
    user_id: uuid.UUID,
    application_id: uuid.UUID,
    contact_id: uuid.UUID,
) -> bool:
    """Delete a person only through the application they are saved against."""
    async with unit_of_work() as db:
        person = await person_repository.get_by_id(db, contact_id, user_id)
        if person is None or person.application_id != application_id:
            return False
        await person_repository.delete(db, person)
    return True
