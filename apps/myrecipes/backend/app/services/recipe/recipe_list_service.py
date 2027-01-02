"""Recipe list service: one page of the recipe library with its rollups, a true total and the next page's cursor.

Not tenant-scoped: public recipes plus the viewer's own private ones (signed out: public only), unless ``owner_me``, which scopes to the viewer's own.
Split from ``recipe_service`` so the list's paging lives on its own.
"""
from __future__ import annotations

import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.recipe_list_cursor import RecipeListCursor
from app.repositories.recipe import (
    cook_log_repository,
    recipe_repository,
    recipe_version_repository,
)
from app.repositories.user import user_repo as user_repository
from app.schemas.recipe.recipe_list_page import RecipeListPage
from app.schemas.recipe.recipe_schemas import RecipeSummary


async def list_public_recipes(
    db: AsyncSession,
    viewer_id: uuid.UUID | None,
    *,
    search: str | None = None,
    limit: int,
    cursor: str | None = None,
    owner_me: bool = False,
) -> RecipeListPage:
    """One page of the library the viewer may read (or only their own with owner_me), and how many match in all.

    ``viewer_id`` is the OPTIONAL current user. When ``owner_me`` is set the
    result is scoped to the viewer's recipes (the route rejects anonymous
    ``owner=me`` with 401 before we get here). Otherwise every non-deleted
    public recipe plus the viewer's own private ones is paged (anonymous: public only). ``total`` is a COUNT with the same filters as the page,
    so a client can show how many there are.

    ``cursor`` is a ``next_cursor`` from an earlier page; the page starts after
    that row's sort key, so rows moved to the top or deleted in between never
    make the next page skip one. A cursor the list didn't hand out raises
    ``InvalidRecipeCursorError``. One extra row is read to tell whether another
    page follows.

    ``is_owner`` is computed per row; ``user_id`` is never returned. Cook-log
    rollups are populated only for recipes the viewer owns — the rollup query
    is issued for owned ids only, so another user's cook data is never read.
    """
    after = RecipeListCursor.decode(cursor) if cursor is not None else None
    if owner_me:
        assert viewer_id is not None  # route guarantees this
        rows = await recipe_repository.list_by_user(
            db, viewer_id, search=search, limit=limit + 1, after=after,
        )
        total = await recipe_repository.count_by_user(db, viewer_id, search=search)
    else:
        rows = await recipe_repository.list_readable(
            db, viewer_id, search=search, limit=limit + 1, after=after,
        )
        total = await recipe_repository.count_readable(db, viewer_id, search=search)
    has_more = len(rows) > limit
    recipes = rows[:limit]
    next_cursor = (
        RecipeListCursor(updated_at=recipes[-1].updated_at, id=recipes[-1].id).encode()
        if has_more
        else None
    )

    recipe_ids = [r.id for r in recipes]
    counts = await recipe_version_repository.counts_and_latest_by_recipe(db, recipe_ids)
    names = await user_repository.display_names_by_ids(db, {r.user_id for r in recipes})

    owned_ids = [
        r.id for r in recipes if viewer_id is not None and r.user_id == viewer_id
    ]
    cooks = await cook_log_repository.best_rating_and_last_cooked_by_recipe(db, owned_ids)

    summaries: list[RecipeSummary] = []
    for r in recipes:
        is_owner = viewer_id is not None and r.user_id == viewer_id
        version_count, latest_number = counts.get(r.id, (0, None))
        best_rating, last_cooked = cooks.get(r.id, (None, None)) if is_owner else (None, None)
        summaries.append(
            RecipeSummary(
                id=r.id,
                title=r.title,
                description=r.description,
                source=r.source,
                created_at=r.created_at,
                updated_at=r.updated_at,
                version_count=version_count,
                latest_version_number=latest_number,
                is_owner=is_owner,
                visibility=r.visibility,
                owner_display_name=names.get(r.user_id, ""),
                best_rating=best_rating,
                last_cooked_at=last_cooked,
            )
        )
    return RecipeListPage(items=summaries, total=total, has_more=has_more, next_cursor=next_cursor)
