"""Repository for ``recipe`` — owns every query against the table.

Routes never touch the ORM, services orchestrate, repositories return ORM
rows. Every public function takes ``user_id`` and filters by it — tenant
scoping is mandatory. Recipes are SOFT-deleted, so reads exclude
``deleted_at IS NOT NULL`` rows.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import ColumnElement, func, or_, select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.recipe_list_constants import DEFAULT_RECIPE_PAGE_SIZE
from app.core.recipe_list_cursor import RecipeListCursor
from app.core.recipe_visibility import VISIBILITY_PUBLIC
from app.models.recipe.recipe import Recipe

# Columns a PATCH may touch. Tenant + server-managed columns are excluded
# (defense in depth on top of the schema's extra='forbid').
_UPDATABLE_COLUMNS: frozenset[str] = frozenset({"title", "description", "source", "visibility"})


async def list_all_by_user(db: AsyncSession, user_id: uuid.UUID) -> list[Recipe]:
    """Every recipe the user owns, soft-deleted ones included, oldest first.

    Data-export only: the export must cover every row still stored about the
    user, so this deliberately does not filter ``deleted_at``.
    """
    result = await db.execute(
        select(Recipe)
        .where(Recipe.user_id == user_id)
        .order_by(Recipe.created_at.asc(), Recipe.id.asc())
    )
    return list(result.scalars().all())


async def get_by_id(
    db: AsyncSession,
    recipe_id: uuid.UUID,
    user_id: uuid.UUID,
    *,
    for_update: bool = False,
) -> Recipe | None:
    """Return the recipe iff it belongs to ``user_id`` and is not soft-deleted.

    ``for_update`` locks the row until commit, so concurrent version writes for
    one recipe run one at a time instead of racing on the next version number.
    """
    stmt = select(Recipe).where(
        Recipe.id == recipe_id,
        Recipe.user_id == user_id,
        Recipe.deleted_at.is_(None),
    )
    if for_update:
        stmt = stmt.with_for_update().execution_options(populate_existing=True)
    result = await db.execute(stmt)
    return result.scalar_one_or_none()


def _library_conditions(search: str | None) -> list[ColumnElement[bool]]:
    """Not deleted, and the optional title search: the filters every list page and its count share."""
    conditions: list[ColumnElement[bool]] = [Recipe.deleted_at.is_(None)]
    if search is not None and search.strip():
        conditions.append(Recipe.title.icontains(search.strip(), autoescape=True))
    return conditions


def readable_by(viewer_id: uuid.UUID | None) -> ColumnElement[bool]:
    """What a viewer may read: a public recipe, or one they own. Anonymous: public only."""
    readable: ColumnElement[bool] = Recipe.visibility == VISIBILITY_PUBLIC
    if viewer_id is not None:
        readable = or_(readable, Recipe.user_id == viewer_id)
    return readable


def _readable_conditions(
    viewer_id: uuid.UUID | None, search: str | None,
) -> list[ColumnElement[bool]]:
    return [readable_by(viewer_id), *_library_conditions(search)]


def _owned_conditions(user_id: uuid.UUID, search: str | None) -> list[ColumnElement[bool]]:
    return [Recipe.user_id == user_id, *_library_conditions(search)]


async def _list_page(
    db: AsyncSession,
    conditions: list[ColumnElement[bool]],
    *,
    limit: int,
    after: RecipeListCursor | None,
) -> list[Recipe]:
    # ``id`` breaks ``updated_at`` ties so the order is total. A page starts strictly after
    # the previous page's last (updated_at, id), so a row moved or removed between page loads
    # never shifts the rows behind it, as an OFFSET would.
    stmt = select(Recipe).where(*conditions)
    if after is not None:
        stmt = stmt.where(
            tuple_(Recipe.updated_at, Recipe.id) < tuple_(after.updated_at, after.id),
        )
    stmt = stmt.order_by(Recipe.updated_at.desc(), Recipe.id.desc()).limit(limit)
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def _count(db: AsyncSession, conditions: list[ColumnElement[bool]]) -> int:
    result = await db.execute(select(func.count()).select_from(Recipe).where(*conditions))
    return int(result.scalar_one())


async def list_by_user(
    db: AsyncSession,
    user_id: uuid.UUID,
    *,
    search: str | None = None,
    limit: int = DEFAULT_RECIPE_PAGE_SIZE,
    after: RecipeListCursor | None = None,
) -> list[Recipe]:
    """One page of a user's non-deleted recipes, most-recently-updated first.

    Tenant-scoped: always filters by ``user_id``. Backs the authenticated
    ``owner=me`` view on the public list route. Optional ``search``:
    case-insensitive substring on ``title``. ``count_by_user`` with the same
    filters gives the total across pages. ``after`` starts the page past that
    row's sort key; None starts at the top.
    """
    return await _list_page(db, _owned_conditions(user_id, search), limit=limit, after=after)


async def count_by_user(
    db: AsyncSession, user_id: uuid.UUID, *, search: str | None = None,
) -> int:
    """How many rows ``list_by_user`` matches across all pages."""
    return await _count(db, _owned_conditions(user_id, search))


async def list_readable(
    db: AsyncSession,
    viewer_id: uuid.UUID | None,
    *,
    search: str | None = None,
    limit: int = DEFAULT_RECIPE_PAGE_SIZE,
    after: RecipeListCursor | None = None,
) -> list[Recipe]:
    """One page of the non-deleted recipes the viewer may read, most-recently-updated first.

    Every public recipe plus the viewer's own private ones (anonymous: public only), so
    the website list matches :func:`get_readable_by_id`. Deliberately NOT tenant-scoped.
    Dedicated function (never a ``user_id=None`` overload of :func:`list_by_user`) so a
    tenant-scoped write path can never fall through to an unscoped query.

    Optional ``search``: case-insensitive substring on ``title`` (bind param).
    ``after`` starts the page past that row's sort key; None starts at the top.
    """
    return await _list_page(db, _readable_conditions(viewer_id, search), limit=limit, after=after)


async def count_readable(
    db: AsyncSession, viewer_id: uuid.UUID | None, *, search: str | None = None,
) -> int:
    """How many rows ``list_readable`` matches across all pages."""
    return await _count(db, _readable_conditions(viewer_id, search))


async def get_readable_by_id(
    db: AsyncSession, recipe_id: uuid.UUID, viewer_id: uuid.UUID | None,
) -> Recipe | None:
    """Return a non-deleted recipe the viewer may read: a public one, or one they own.

    Read companion to :func:`get_by_id`. A soft-deleted, missing or someone
    else's private recipe returns ``None`` (the route maps all three to an
    identical 404, so a private recipe's existence never leaks).
    """
    result = await db.execute(
        select(Recipe).where(
            Recipe.id == recipe_id,
            Recipe.deleted_at.is_(None),
            readable_by(viewer_id),
        )
    )
    return result.scalar_one_or_none()


async def exists_by_id(db: AsyncSession, recipe_id: uuid.UUID) -> bool:
    """Whether a recipe row with this id exists, soft-deleted or not, whoever owns it."""
    result = await db.execute(select(Recipe.id).where(Recipe.id == recipe_id))
    return result.first() is not None


async def create(db: AsyncSession, recipe: Recipe) -> Recipe:
    db.add(recipe)
    await db.flush()
    await db.refresh(recipe)
    return recipe


async def update(db: AsyncSession, recipe: Recipe, updates: dict[str, Any]) -> Recipe:
    safe_fields = {k: v for k, v in updates.items() if k in _UPDATABLE_COLUMNS}
    for key, value in safe_fields.items():
        setattr(recipe, key, value)
    await db.flush()
    await db.refresh(recipe)
    return recipe


async def touch(db: AsyncSession, recipe: Recipe) -> None:
    """Bump ``updated_at`` explicitly — ``onupdate`` doesn't fire on an otherwise-clean row."""
    recipe.updated_at = datetime.now(timezone.utc)
    await db.flush()


async def soft_delete(db: AsyncSession, recipe: Recipe) -> None:
    """Mark a recipe deleted (reversible). Versions/cooks are retained."""
    recipe.deleted_at = datetime.now(timezone.utc)
    await db.flush()
