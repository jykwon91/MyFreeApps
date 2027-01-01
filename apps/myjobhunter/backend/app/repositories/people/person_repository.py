"""Every query against ``people``. Each one filters by ``user_id``."""
from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.enums import PersonStatus
from app.models.people.person import Person

_UPDATABLE_COLUMNS = frozenset(
    {
        "application_id", "name", "title", "email", "linkedin_url", "linkedin_slug", "role", "notes",
        "status", "status_changed_at", "next_follow_up_on", "connection_note", "follow_up_message",
    },
)


async def list_for_user(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    company_id: uuid.UUID | None = None,
    application_id: uuid.UUID | None = None,
    status: str | None = None,
    due_on: date | None = None,
) -> list[Person]:
    """The user's people, each with their company loaded.

    Oldest first; asked for by ``status`` or ``due_on``, the earliest follow-up
    day first. ``due_on`` keeps those to follow up with by that day.
    """
    query = select(Person).options(selectinload(Person.company)).where(Person.user_id == user_id)
    if company_id is not None:
        query = query.where(Person.company_id == company_id)
    if application_id is not None:
        query = query.where(Person.application_id == application_id)
    if status is not None:
        query = query.where(Person.status == status)
    if due_on is not None:
        query = query.where(Person.next_follow_up_on <= due_on, Person.status != PersonStatus.CLOSED)
    order = [Person.created_at.asc(), Person.id.asc()]
    if status is not None or due_on is not None:
        order.insert(0, Person.next_follow_up_on.asc().nulls_last())
    result = await db.execute(query.order_by(*order))
    return list(result.scalars().all())


async def get_by_id(
    db: AsyncSession, person_id: uuid.UUID, user_id: uuid.UUID, *, for_update: bool = False,
) -> Person | None:
    """``for_update`` locks the row until commit, so a check of ``updated_at``
    holds until the write: a concurrent writer waits, then reads what this one wrote."""
    query = (
        select(Person)
        .options(selectinload(Person.company))
        .where(Person.id == person_id, Person.user_id == user_id)
    )
    if for_update:
        query = query.with_for_update(of=Person).execution_options(populate_existing=True)
    result = await db.execute(query)
    return result.scalar_one_or_none()


async def get_by_linkedin_slug(db: AsyncSession, slug: str, user_id: uuid.UUID) -> Person | None:
    result = await db.execute(
        select(Person).where(Person.linkedin_slug == slug, Person.user_id == user_id),
    )
    return result.scalar_one_or_none()


async def list_by_slugs_or_companies(
    db: AsyncSession, user_id: uuid.UUID, *, slugs: set[str], company_ids: set[uuid.UUID],
) -> list[Person]:
    """The user's people with one of ``slugs``, or with no profile slug at one of the companies."""
    result = await db.execute(
        select(Person)
        .options(selectinload(Person.company))
        .where(
            Person.user_id == user_id,
            or_(
                Person.linkedin_slug.in_(slugs),
                Person.linkedin_slug.is_(None) & Person.company_id.in_(company_ids),
            ),
        )
        .order_by(Person.created_at.asc(), Person.id.asc()),
    )
    return list(result.scalars().all())


async def create(db: AsyncSession, person: Person) -> Person:
    db.add(person)
    await db.flush()
    await db.refresh(person)
    await db.refresh(person, ["company"])
    return person


async def update(db: AsyncSession, person: Person, updates: dict[str, object]) -> Person:
    unknown = updates.keys() - _UPDATABLE_COLUMNS
    if unknown:
        raise ValueError(f"Not updatable on people: {sorted(unknown)}")
    for column, value in updates.items():
        setattr(person, column, value)
    await db.flush()
    await db.refresh(person)
    await db.refresh(person, ["company"])
    return person


async def move_application_people(
    db: AsyncSession, application_id: uuid.UUID, company_id: uuid.UUID, user_id: uuid.UUID,
) -> None:
    """Keep an application's people at its company when the company is changed."""
    for person in await list_for_user(db, user_id, application_id=application_id):
        person.company_id = company_id
    await db.flush()


async def delete(db: AsyncSession, person: Person) -> None:
    await db.delete(person)
    await db.flush()
