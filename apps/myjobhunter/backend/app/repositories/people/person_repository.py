"""Every query against ``people``. Each one filters by ``user_id``."""
from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.people.person import Person

_UPDATABLE_COLUMNS = frozenset(
    {"application_id", "name", "title", "email", "linkedin_url", "linkedin_slug", "role", "notes"},
)


async def list_for_user(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    company_id: uuid.UUID | None = None,
    application_id: uuid.UUID | None = None,
) -> list[Person]:
    """The user's people, oldest first, optionally narrowed to a company or application."""
    query = select(Person).where(Person.user_id == user_id)
    if company_id is not None:
        query = query.where(Person.company_id == company_id)
    if application_id is not None:
        query = query.where(Person.application_id == application_id)
    result = await db.execute(query.order_by(Person.created_at.asc(), Person.id.asc()))
    return list(result.scalars().all())


async def get_by_id(db: AsyncSession, person_id: uuid.UUID, user_id: uuid.UUID) -> Person | None:
    result = await db.execute(
        select(Person).where(Person.id == person_id, Person.user_id == user_id),
    )
    return result.scalar_one_or_none()


async def get_by_linkedin_slug(db: AsyncSession, slug: str, user_id: uuid.UUID) -> Person | None:
    result = await db.execute(
        select(Person).where(Person.linkedin_slug == slug, Person.user_id == user_id),
    )
    return result.scalar_one_or_none()


async def create(db: AsyncSession, person: Person) -> Person:
    db.add(person)
    await db.flush()
    await db.refresh(person)
    return person


async def update(db: AsyncSession, person: Person, updates: dict[str, object]) -> Person:
    unknown = updates.keys() - _UPDATABLE_COLUMNS
    if unknown:
        raise ValueError(f"Not updatable on people: {sorted(unknown)}")
    for column, value in updates.items():
        setattr(person, column, value)
    await db.flush()
    await db.refresh(person)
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
