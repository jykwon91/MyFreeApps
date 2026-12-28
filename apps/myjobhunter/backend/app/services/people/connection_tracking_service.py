"""Saving a LinkedIn connection as a person to keep up with."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.db.violated_constraint import violated_constraint_name

from app.core.company_key import company_key
from app.core.enums import PersonStatus
from app.core.follow_up_rules import follow_up_changes
from app.db.session import unit_of_work
from app.mappers.person_mapper import to_person_response
from app.models.people.linkedin_connection import LinkedInConnection
from app.models.people.person import PERSON_LINKEDIN_UNIQUE_NAME, Person
from app.repositories.application import application_repository
from app.repositories.company import company_repository
from app.repositories.people import linkedin_connection_repository, person_repository
from app.schemas.people.linkedin_track_request import LinkedInTrackRequest
from app.schemas.people.person_response import PersonResponse
from app.services.people.connection_identity import connection_key, full_name, person_key
from app.services.people.invalid_person_field_error import InvalidPersonFieldError
from app.services.people.user_today import today_for_user


async def track(
    user_id: uuid.UUID, connection_id: uuid.UUID, request: LinkedInTrackRequest,
) -> tuple[PersonResponse, bool] | None:
    """The person for this connection, and whether it was just created.

    Someone already saved is returned as they are. ``None`` when the connection
    or company isn't the caller's, or the connection isn't at that company.
    """
    try:
        return await _track(user_id, connection_id, request)
    except IntegrityError as exc:
        if violated_constraint_name(exc) != PERSON_LINKEDIN_UNIQUE_NAME:
            raise
        # The person form saved the same profile meanwhile; this now finds it.
        return await _track(user_id, connection_id, request)


async def _track(
    user_id: uuid.UUID, connection_id: uuid.UUID, request: LinkedInTrackRequest,
) -> tuple[PersonResponse, bool] | None:
    async with unit_of_work() as db:
        # Also serialises two taps on Track, which no index stops without a profile link.
        await linkedin_connection_repository.lock_for_user(db, user_id)
        connection = await linkedin_connection_repository.get_by_id(db, connection_id, user_id)
        company = await company_repository.get_by_id(db, request.company_id, user_id)
        if connection is None or company is None or connection.company_key != company_key(company.name):
            return None
        today = await today_for_user(db, user_id)
        existing = await _saved_person(db, user_id, connection, company.id)
        if existing is not None:
            return to_person_response(existing, today, is_first_degree=True), False
        if request.application_id is not None:
            application = await application_repository.get_by_id(db, request.application_id, user_id)
            if application is None or application.company_id != company.id:
                raise InvalidPersonFieldError("application_id", "Application not found at this company")
        person = await person_repository.create(db, Person(
            user_id=user_id,
            company_id=company.id,
            application_id=request.application_id,
            name=full_name(connection),
            title=connection.position or None,
            linkedin_url=connection.profile_url if connection.linkedin_slug else None,
            linkedin_slug=connection.linkedin_slug,
            status=PersonStatus.CONNECTED,
            status_changed_at=datetime.now(timezone.utc),
            **follow_up_changes(PersonStatus.CONNECTED, today),
        ))
        return to_person_response(person, today, is_first_degree=True), True


async def _saved_person(
    db: AsyncSession, user_id: uuid.UUID, connection: LinkedInConnection, company_id: uuid.UUID,
) -> Person | None:
    people = await person_repository.list_by_slugs_or_companies(
        db,
        user_id,
        slugs={connection.linkedin_slug} if connection.linkedin_slug else set(),
        company_ids={company_id},
    )
    wanted = connection_key(connection)
    return next((person for person in people if person_key(person) == wanted), None)
