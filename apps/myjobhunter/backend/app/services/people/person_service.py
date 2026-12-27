"""Saving and editing people.

Writes commit in their own ``unit_of_work``. A LinkedIn profile is saved once
per user; the unique index backs that up when two saves race.
"""
from __future__ import annotations

import uuid
from datetime import date, datetime, timezone

from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.follow_up_rules import follow_up_changes
from app.core.linkedin_profile import parse_linkedin_profile
from app.core.person_limits import LINKEDIN_URL_PROBLEM
from app.db.session import unit_of_work
from app.db.violated_constraint import violated_constraint_name
from app.mappers.person_mapper import to_person_response
from app.models.people.person import PERSON_LINKEDIN_UNIQUE_NAME, Person
from app.repositories.application import application_repository
from app.repositories.company import company_repository
from app.repositories.people import person_repository
from app.schemas.people.person_create_request import PersonCreateRequest
from app.schemas.people.person_response import PersonResponse
from app.schemas.people.person_update_request import PersonUpdateRequest
from app.services.people.duplicate_linkedin_profile_error import DuplicateLinkedInProfileError
from app.services.people.first_degree import first_degree_person_ids
from app.services.people.invalid_person_field_error import InvalidPersonFieldError
from app.services.people.person_changed_error import PersonChangedError
from app.services.people.user_today import today_for_user

_IDENTIFYING_FIELDS = ("name", "email", "linkedin_url")


async def list_people(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    company_id: uuid.UUID | None = None,
    application_id: uuid.UUID | None = None,
    status: str | None = None,
    due: bool = False,
) -> list[PersonResponse]:
    today = await today_for_user(db, user_id)
    people = await person_repository.list_for_user(
        db,
        user_id,
        company_id=company_id,
        application_id=application_id,
        status=status,
        due_on=today if due else None,
    )
    first_degree = await first_degree_person_ids(db, user_id, people)
    return [
        to_person_response(person, today, is_first_degree=person.id in first_degree) for person in people
    ]


async def get_person(db: AsyncSession, user_id: uuid.UUID, person_id: uuid.UUID) -> PersonResponse | None:
    person = await person_repository.get_by_id(db, person_id, user_id)
    if person is None:
        return None
    return await to_response(db, person)


async def to_response(db: AsyncSession, person: Person) -> PersonResponse:
    """A loaded person (company included) as the API returns them, on the user's own today."""
    return await _to_response(db, person, await today_for_user(db, person.user_id))


async def create_person(user_id: uuid.UUID, request: PersonCreateRequest) -> PersonResponse:
    profile = parse_linkedin_profile(request.linkedin_url or "")
    slug = profile.slug if profile else None
    try:
        async with unit_of_work() as db:
            if await company_repository.get_by_id(db, request.company_id, user_id) is None:
                raise InvalidPersonFieldError("company_id", "Company not found")
            if request.application_id is not None:
                await _require_application_at(db, user_id, request.application_id, request.company_id)
            await _require_unsaved_profile(db, user_id, slug)
            person = await person_repository.create(
                db, Person(user_id=user_id, linkedin_slug=slug, **request.model_dump()),
            )
            response = await _to_response(db, person, await today_for_user(db, user_id))
    except IntegrityError as exc:
        await _raise_if_duplicate_profile(exc, user_id, slug)
        raise
    return response


async def update_person(
    user_id: uuid.UUID, person_id: uuid.UUID, request: PersonUpdateRequest,
) -> PersonResponse | None:
    """Apply a PATCH. ``None`` when the person isn't the caller's.

    Raises:
        PersonChangedError: ``expected_updated_at`` is not the person's version and the
            update would change something (see ``_is_already_applied``).
    """
    slug: str | None = None
    updates = request.model_dump(exclude_unset=True)
    expected = updates.pop("expected_updated_at", None)
    try:
        async with unit_of_work() as db:
            person = await person_repository.get_by_id(db, person_id, user_id, for_update=True)
            if person is None:
                return None
            if expected is not None and expected != person.updated_at:
                current = await _to_response(db, person, await today_for_user(db, user_id))
                if _is_already_applied(person, updates):
                    return current
                raise PersonChangedError(current)
            if "linkedin_url" in updates:
                slug = await _apply_linkedin_change(db, person, updates)
            application_id = updates.get("application_id")
            if application_id is not None and application_id != person.application_id:
                await _require_application_at(db, user_id, application_id, person.company_id)
            if not any(updates.get(key, getattr(person, key)) for key in _IDENTIFYING_FIELDS):
                raise InvalidPersonFieldError("name", "Keep a name, an email or a LinkedIn profile link.")
            today = await today_for_user(db, user_id)
            _apply_status_change(person, updates, today)
            person = await person_repository.update(db, person, updates)
            response = await _to_response(db, person, today)
    except IntegrityError as exc:
        await _raise_if_duplicate_profile(exc, user_id, slug)
        raise
    return response


async def delete_person(user_id: uuid.UUID, person_id: uuid.UUID) -> bool:
    async with unit_of_work() as db:
        person = await person_repository.get_by_id(db, person_id, user_id)
        if person is None:
            return False
        await person_repository.delete(db, person)
    return True


async def _to_response(db: AsyncSession, person: Person, today: date) -> PersonResponse:
    first_degree = await first_degree_person_ids(db, person.user_id, [person])
    return to_person_response(person, today, is_first_degree=person.id in first_degree)


def _is_already_applied(person: Person, updates: dict[str, object]) -> bool:
    """Every field the update sends already holds its value: a retry of an update whose
    answer was lost, or the same change made elsewhere. Writing it would change nothing."""
    return all(_holds(person, key, value) for key, value in updates.items())


def _holds(person: Person, key: str, value: object) -> bool:
    """Whether the person already holds ``value`` as the update would store it (a profile link is normalised)."""
    stored = getattr(person, key)
    if key != "linkedin_url" or value is None:
        return value == stored
    if str(value).strip() == (stored or "").strip():
        return True
    profile = parse_linkedin_profile(str(value))
    return profile is not None and profile.url == stored


def _apply_status_change(person: Person, updates: dict[str, object], today: date) -> None:
    """Stamp a new status and set its follow-up day, unless the request named one."""
    status = updates.get("status")
    if status is None or status == person.status:
        return
    updates["status_changed_at"] = datetime.now(timezone.utc)
    if "next_follow_up_on" not in updates:
        updates.update(follow_up_changes(str(status), today))


async def _apply_linkedin_change(
    db: AsyncSession, person: Person, updates: dict[str, object],
) -> str | None:
    """Normalise a changed URL into ``updates``; leave an unchanged one alone."""
    value = updates["linkedin_url"]
    if value is None:
        updates["linkedin_slug"] = None
        return None
    if str(value).strip() == (person.linkedin_url or "").strip():
        del updates["linkedin_url"]
        return None
    profile = parse_linkedin_profile(str(value))
    if profile is None:
        raise InvalidPersonFieldError("linkedin_url", LINKEDIN_URL_PROBLEM)
    if profile.slug != person.linkedin_slug:
        await _require_unsaved_profile(db, person.user_id, profile.slug)
    updates["linkedin_url"] = profile.url
    updates["linkedin_slug"] = profile.slug
    return profile.slug


async def _require_application_at(
    db: AsyncSession, user_id: uuid.UUID, application_id: uuid.UUID, company_id: uuid.UUID,
) -> None:
    application = await application_repository.get_by_id(db, application_id, user_id)
    if application is None or application.company_id != company_id:
        raise InvalidPersonFieldError("application_id", "Application not found at this company")


async def _require_unsaved_profile(db: AsyncSession, user_id: uuid.UUID, slug: str | None) -> None:
    if slug is None:
        return
    existing = await person_repository.get_by_linkedin_slug(db, slug, user_id)
    if existing is not None:
        raise DuplicateLinkedInProfileError(existing.id)


async def _raise_if_duplicate_profile(
    exc: IntegrityError, user_id: uuid.UUID, slug: str | None,
) -> None:
    """A save that lost a race for the profile gets the same answer as a later one."""
    if slug is None or violated_constraint_name(exc) != PERSON_LINKEDIN_UNIQUE_NAME:
        return
    async with unit_of_work() as db:
        await _require_unsaved_profile(db, user_id, slug)
