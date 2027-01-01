"""Data access for dishes. Every read and write is scoped to one user."""
import uuid
from collections.abc import Mapping, Sequence

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.visit_not_found_error import VisitNotFoundError
from app.models.food_log.dish import Dish
from app.repositories.food_log.idempotent_insert import insert_or_get


async def insert_idempotent(db: AsyncSession, values: Mapping[str, object]) -> tuple[Dish, bool]:
    """Insert the dish unless the user already has one with this ``client_id``; returns it and whether it is new."""

    async def find() -> Dish | None:
        query = select(Dish).where(Dish.user_id == values["user_id"], Dish.client_id == values["client_id"])
        return (await db.execute(query.execution_options(populate_existing=True))).scalar_one_or_none()

    return await insert_or_get(
        db, Dish, values, find=find, constraint="uq_dish_user_client_id",
        parent_missing={"fk_dish_visit_user": VisitNotFoundError},
    )


async def get_for_user(db: AsyncSession, user_id: uuid.UUID, dish_id: uuid.UUID) -> Dish | None:
    result = await db.execute(select(Dish).where(Dish.id == dish_id, Dish.user_id == user_id))
    return result.scalar_one_or_none()


async def list_for_visit(db: AsyncSession, user_id: uuid.UUID, visit_id: uuid.UUID) -> list[Dish]:
    result = await db.execute(
        select(Dish).where(Dish.user_id == user_id, Dish.visit_id == visit_id).order_by(Dish.created_at, Dish.id),
    )
    return list(result.scalars().all())


async def list_for_visits(db: AsyncSession, user_id: uuid.UUID, visit_ids: Sequence[uuid.UUID]) -> list[Dish]:
    """The dishes of several visits in one query, oldest first."""
    result = await db.execute(
        select(Dish).where(Dish.user_id == user_id, Dish.visit_id.in_(visit_ids)).order_by(Dish.created_at, Dish.id),
    )
    return list(result.scalars().all())


async def list_for_user(db: AsyncSession, user_id: uuid.UUID) -> list[Dish]:
    """Every dish of the user, for the export."""
    result = await db.execute(select(Dish).where(Dish.user_id == user_id).order_by(Dish.created_at, Dish.id))
    return list(result.scalars().all())


async def save(db: AsyncSession, dish: Dish) -> Dish:
    await db.flush()
    await db.refresh(dish)
    return dish


async def delete_for_user(db: AsyncSession, user_id: uuid.UUID, dish_id: uuid.UUID) -> None:
    await db.execute(delete(Dish).where(Dish.id == dish_id, Dish.user_id == user_id))
