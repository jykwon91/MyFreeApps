"""Recipe domain service — orchestration for recipes, versions, and cook logs.

Layered architecture: routes -> services -> repositories. Services load via
repos, decide, persist via repos, and commit; mappers convert ORM -> DTO; the
pure diff engine computes version differences. Every public function takes
``user_id`` and forwards it to tenant-scoped repo queries (defense in depth).

The version model is the product's core: a recipe always has a "current"
version = its latest. A tweak creates a NEW immutable version (copying the
base's content forward, then applying edits). Restore copies an old version
forward as a new latest version, so history is never rewritten.
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.session import unit_of_work
from app.models.recipe.cook_log import CookLog
from app.models.recipe.recipe import Recipe
from app.models.recipe.recipe_ingredient import RecipeIngredient
from app.models.recipe.recipe_step import RecipeStep
from app.models.recipe.recipe_version import RecipeVersion
from app.repositories.recipe import (
    cook_log_repository,
    recipe_repository,
    recipe_version_repository,
)
from app.repositories.user import user_repo as user_repository
from app.schemas.recipe.cook_log_schemas import CookLogCreateRequest, CookLogResponse
from app.schemas.recipe.diff_schemas import DiffResponse
from app.schemas.recipe.recipe_schemas import (
    RecipeCreateRequest,
    RecipeDetailResponse,
    RecipeUpdateRequest,
)
from app.schemas.recipe.version_schemas import (
    VersionCreateRequest,
    VersionResponse,
    VersionSummary,
)
from app.services.recipe import recipe_mappers, version_diff
from app.services.recipe.version_snapshots import (
    check_lineage_keys,
    make_ingredients,
    make_steps,
)


class InvalidBaseVersionError(ValueError):
    """Raised when a tweak/diff references a base version that doesn't exist
    for this recipe. The route maps it to HTTP 400."""


async def _build_detail(
    db: AsyncSession,
    recipe: Recipe,
    versions: list[RecipeVersion],
    viewer_id: uuid.UUID | None,
) -> RecipeDetailResponse:
    """Assemble a recipe's detail DTO (summary rollups + full latest version).

    ``viewer_id`` is the OPTIONAL current user. ``is_owner`` is computed against
    it; the owner's ``user_id`` is never placed on the wire. Cook-log rollups
    (``best_rating`` / ``last_cooked_at``) are owner-private — they stay ``None``
    for any non-owner viewer, and the rollup query is only issued when the
    viewer owns the recipe (so another user's cook data is never even read).

    ``versions`` is passed in by the caller so the right access path is used —
    tenant-scoped for write flows, the public (recipe-scoped) listing for public
    reads. Reads see flushed-but-uncommitted rows, so callers may invoke this
    before committing a write.
    """
    is_owner = viewer_id is not None and viewer_id == recipe.user_id
    latest = versions[-1] if versions else None

    best_rating: int | None = None
    last_cooked: datetime | None = None
    if is_owner:
        best_map = await cook_log_repository.best_rating_and_last_cooked_by_recipe(
            db, [recipe.id]
        )
        best_rating, last_cooked = best_map.get(recipe.id, (None, None))

    names = await user_repository.display_names_by_ids(db, {recipe.user_id})

    latest_dto: VersionResponse | None = None
    if latest is not None:
        ingredients = await recipe_version_repository.get_ingredients(db, latest.id)
        steps = await recipe_version_repository.get_steps(db, latest.id)
        latest_dto = recipe_mappers.to_version_response(latest, ingredients, steps)

    return RecipeDetailResponse(
        id=recipe.id,
        title=recipe.title,
        description=recipe.description,
        source=recipe.source,
        created_at=recipe.created_at,
        updated_at=recipe.updated_at,
        version_count=len(versions),
        latest_version_number=latest.version_number if latest else None,
        is_owner=is_owner,
        visibility=recipe.visibility,
        owner_display_name=names.get(recipe.user_id, ""),
        best_rating=best_rating,
        last_cooked_at=last_cooked,
        latest_version=latest_dto,
    )


# ---------------------------------------------------------------------------
# Recipe CRUD
# ---------------------------------------------------------------------------


async def create_recipe(
    user_id: uuid.UUID, req: RecipeCreateRequest,
) -> RecipeDetailResponse:
    """Create a recipe and its first version (v1) atomically.

    Raises InvalidLineageKeyError if an ingredient carries a lineage_key (v1 has no base).
    """
    check_lineage_keys(req.ingredients, None)
    async with unit_of_work() as db:
        recipe = Recipe(
            user_id=user_id,
            title=req.title,
            description=req.description,
            source=req.source,
            visibility=req.visibility,
        )
        await recipe_repository.create(db, recipe)

        version = RecipeVersion(
            recipe_id=recipe.id,
            user_id=user_id,
            version_number=1,
            parent_version_id=None,
            change_note=None,
            servings=req.servings,
            prep_minutes=req.prep_minutes,
            cook_minutes=req.cook_minutes,
        )
        await recipe_version_repository.create(db, version)
        await recipe_version_repository.add_ingredients(
            db, make_ingredients(version.id, req.ingredients)
        )
        await recipe_version_repository.add_steps(db, make_steps(version.id, req.steps))

        versions = await recipe_version_repository.list_by_recipe(db, recipe.id, user_id)
        detail = await _build_detail(db, recipe, versions, user_id)
        return detail


async def get_public_recipe_detail(
    db: AsyncSession, viewer_id: uuid.UUID | None, recipe_id: uuid.UUID,
) -> RecipeDetailResponse | None:
    """Recipe detail for a public recipe, or the viewer's own. Returns None for a missing,
    soft-deleted or someone else's private recipe
    (the route maps all to to an identical 404 — no soft-delete existence leak).
    """
    recipe = await recipe_repository.get_readable_by_id(db, recipe_id, viewer_id)
    if recipe is None:
        return None
    versions = await recipe_version_repository.list_readable_by_recipe(db, recipe.id, viewer_id)
    return await _build_detail(db, recipe, versions, viewer_id)


async def update_recipe(
    user_id: uuid.UUID, recipe_id: uuid.UUID, req: RecipeUpdateRequest,
) -> RecipeDetailResponse | None:
    async with unit_of_work() as db:
        recipe = await recipe_repository.get_by_id(db, recipe_id, user_id)
        if recipe is None:
            return None
        updates = req.model_dump(exclude_unset=True)
        if updates:
            await recipe_repository.update(db, recipe, updates)
        versions = await recipe_version_repository.list_by_recipe(db, recipe.id, user_id)
        detail = await _build_detail(db, recipe, versions, user_id)
        return detail


async def delete_recipe(
    user_id: uuid.UUID, recipe_id: uuid.UUID,
) -> bool:
    async with unit_of_work() as db:
        recipe = await recipe_repository.get_by_id(db, recipe_id, user_id)
        if recipe is None:
            return False
        await recipe_repository.soft_delete(db, recipe)
        return True


# ---------------------------------------------------------------------------
# Versions (the tweak history)
# ---------------------------------------------------------------------------


async def list_public_versions(
    db: AsyncSession, viewer_id: uuid.UUID | None, recipe_id: uuid.UUID,
) -> list[VersionSummary] | None:
    """Public version timeline. Returns None for a missing/soft-deleted recipe.

    Per-version cook rollups (``cook_count`` / ``best_rating``) are owner-
    private: they are populated only when the viewer owns the recipe, and stay
    ``None`` for everyone else. The rollup query runs for owners only.
    """
    recipe = await recipe_repository.get_readable_by_id(db, recipe_id, viewer_id)
    if recipe is None:
        return None
    versions = await recipe_version_repository.list_readable_by_recipe(db, recipe_id, viewer_id)
    is_owner = viewer_id is not None and viewer_id == recipe.user_id

    if is_owner:
        agg = await cook_log_repository.counts_and_best_by_version(
            db, [v.id for v in versions]
        )
        return [
            VersionSummary(
                id=v.id,
                version_number=v.version_number,
                change_note=v.change_note,
                created_at=v.created_at,
                cook_count=agg.get(v.id, (0, None))[0],
                best_rating=agg.get(v.id, (0, None))[1],
            )
            for v in versions
        ]

    return [
        VersionSummary(
            id=v.id,
            version_number=v.version_number,
            change_note=v.change_note,
            created_at=v.created_at,
            cook_count=None,
            best_rating=None,
        )
        for v in versions
    ]


async def get_public_version(
    db: AsyncSession, viewer_id: uuid.UUID | None, recipe_id: uuid.UUID, version_id: uuid.UUID,
) -> VersionResponse | None:
    """Public single version. None for a missing/soft-deleted recipe or a
    version that isn't part of it. ``VersionResponse`` carries no cook data, so
    no viewer gating is needed here.
    """
    recipe = await recipe_repository.get_readable_by_id(db, recipe_id, viewer_id)
    if recipe is None:
        return None
    version = await recipe_version_repository.get_readable_by_id(db, version_id, recipe_id, viewer_id)
    if version is None:
        return None
    ingredients = await recipe_version_repository.get_ingredients(db, version.id)
    steps = await recipe_version_repository.get_steps(db, version.id)
    return recipe_mappers.to_version_response(version, ingredients, steps)


async def create_version(
    user_id: uuid.UUID, recipe_id: uuid.UUID, req: VersionCreateRequest,
) -> VersionResponse | None:
    """Create a new version (a tweak). Returns None if the recipe is missing.

    Raises InvalidBaseVersionError if ``base_version_id`` is given but doesn't
    belong to this recipe, and InvalidLineageKeyError if an ingredient's
    lineage_key repeats or isn't one of the base version's.
    """
    async with unit_of_work() as db:
        # Lock the recipe row so two concurrent saves can't read the same max version number.
        recipe = await recipe_repository.get_by_id(db, recipe_id, user_id, for_update=True)
        if recipe is None:
            return None

        base: RecipeVersion | None
        if req.base_version_id is not None:
            base = await recipe_version_repository.get_by_id(db, req.base_version_id, user_id)
            if base is None or base.recipe_id != recipe_id:
                raise InvalidBaseVersionError("base_version_id is not a version of this recipe")
        else:
            base = await recipe_version_repository.get_latest(db, recipe_id, user_id)
        base_ingredients = (
            await recipe_version_repository.get_ingredients(db, base.id) if base else []
        )
        check_lineage_keys(req.ingredients, base_ingredients)

        next_number = await recipe_version_repository.max_version_number(db, recipe_id) + 1
        version = RecipeVersion(
            recipe_id=recipe_id,
            user_id=user_id,
            version_number=next_number,
            parent_version_id=base.id if base else None,
            change_note=req.change_note,
            # Inherit only a field the tweak leaves out; an explicit null clears it.
            servings=req.servings if "servings" in req.model_fields_set else (base.servings if base else None),
            prep_minutes=req.prep_minutes if "prep_minutes" in req.model_fields_set else (base.prep_minutes if base else None),
            cook_minutes=req.cook_minutes if "cook_minutes" in req.model_fields_set else (base.cook_minutes if base else None),
        )
        await recipe_version_repository.create(db, version)

        ingredients = make_ingredients(version.id, req.ingredients)
        steps = make_steps(version.id, req.steps)
        await recipe_version_repository.add_ingredients(db, ingredients)
        await recipe_version_repository.add_steps(db, steps)
        # A tweak changes the recipe's content, so it moves to the top of the library list.
        await recipe_repository.touch(db, recipe)

        dto = recipe_mappers.to_version_response(version, ingredients, steps)
        return dto


async def restore_version(
    user_id: uuid.UUID, recipe_id: uuid.UUID, version_id: uuid.UUID,
) -> VersionResponse | None:
    """Copy an old version forward as a new latest version (history-preserving)."""
    async with unit_of_work() as db:
        # Lock the recipe row so two concurrent saves can't read the same max version number.
        recipe = await recipe_repository.get_by_id(db, recipe_id, user_id, for_update=True)
        if recipe is None:
            return None
        source = await recipe_version_repository.get_by_id(db, version_id, user_id)
        if source is None or source.recipe_id != recipe_id:
            return None

        source_ingredients = await recipe_version_repository.get_ingredients(db, source.id)
        source_steps = await recipe_version_repository.get_steps(db, source.id)

        next_number = await recipe_version_repository.max_version_number(db, recipe_id) + 1
        new_version = RecipeVersion(
            recipe_id=recipe_id,
            user_id=user_id,
            version_number=next_number,
            parent_version_id=source.id,
            change_note=f"Restored from v{source.version_number}",
            servings=source.servings,
            prep_minutes=source.prep_minutes,
            cook_minutes=source.cook_minutes,
        )
        await recipe_version_repository.create(db, new_version)

        # Copy snapshots forward — NEW rows, SAME lineage_key so the diff against the
        # restored version reads cleanly.
        new_ingredients = [
            RecipeIngredient(
                version_id=new_version.id,
                lineage_key=src.lineage_key,
                position=src.position,
                name=src.name,
                quantity=src.quantity,
                unit=src.unit,
                note=src.note,
            )
            for src in source_ingredients
        ]
        new_steps = [
            RecipeStep(version_id=new_version.id, position=src.position, instruction=src.instruction)
            for src in source_steps
        ]
        await recipe_version_repository.add_ingredients(db, new_ingredients)
        await recipe_version_repository.add_steps(db, new_steps)
        await recipe_repository.touch(db, recipe)

        dto = recipe_mappers.to_version_response(new_version, new_ingredients, new_steps)
        return dto


async def diff_public_versions(
    db: AsyncSession,
    viewer_id: uuid.UUID | None,
    recipe_id: uuid.UUID,
    version_id: uuid.UUID,
    against_id: uuid.UUID | None = None,
) -> DiffResponse | None:
    """Public diff of ``version_id`` against ``against_id`` (default: its parent).

    None for a missing/soft-deleted recipe or a ``version_id`` that isn't part
    of it. Raises InvalidBaseVersionError (route -> 400) when an explicit
    ``against`` isn't a version of this recipe. Diffs expose only version
    content — no cook data — so no viewer gating is required.
    """
    recipe = await recipe_repository.get_readable_by_id(db, recipe_id, viewer_id)
    if recipe is None:
        return None
    to_version = await recipe_version_repository.get_readable_by_id(
        db, version_id, recipe_id, viewer_id,
    )
    if to_version is None:
        return None

    if against_id is not None:
        from_version = await recipe_version_repository.get_readable_by_id(
            db, against_id, recipe_id, viewer_id,
        )
        if from_version is None:
            raise InvalidBaseVersionError("against version is not a version of this recipe")
    elif to_version.parent_version_id is not None:
        from_version = await recipe_version_repository.get_readable_by_id(
            db, to_version.parent_version_id, recipe_id, viewer_id,
        )
    else:
        from_version = None  # v1 — nothing precedes it; everything is "added".

    to_ingredients = await recipe_version_repository.get_ingredients(db, to_version.id)
    to_steps = await recipe_version_repository.get_steps(db, to_version.id)

    if from_version is None:
        from_ingredients: list[RecipeIngredient] = []
        from_steps: list[RecipeStep] = []
    else:
        from_ingredients = await recipe_version_repository.get_ingredients(db, from_version.id)
        from_steps = await recipe_version_repository.get_steps(db, from_version.id)

    return DiffResponse(
        from_version_id=from_version.id if from_version else None,
        from_version_number=from_version.version_number if from_version else None,
        to_version_id=to_version.id,
        to_version_number=to_version.version_number,
        field_changes=version_diff.diff_fields(from_version, to_version),
        ingredient_changes=version_diff.diff_ingredients(from_ingredients, to_ingredients),
        step_changes=version_diff.diff_steps(from_steps, to_steps),
        order_changed=version_diff.order_changed(
            from_ingredients, to_ingredients, from_steps, to_steps,
        ),
    )


# ---------------------------------------------------------------------------
# Cook logs
# ---------------------------------------------------------------------------


async def log_cook(
    user_id: uuid.UUID,
    recipe_id: uuid.UUID,
    version_id: uuid.UUID,
    req: CookLogCreateRequest,
) -> CookLogResponse | None:
    async with unit_of_work() as db:
        recipe = await recipe_repository.get_by_id(db, recipe_id, user_id)
        if recipe is None:
            return None
        version = await recipe_version_repository.get_by_id(db, version_id, user_id)
        if version is None or version.recipe_id != recipe_id:
            return None

        cook = CookLog(
            version_id=version_id,
            user_id=user_id,
            cooked_at=req.cooked_at or datetime.now(timezone.utc),
            rating=req.rating,
            outcome_notes=req.outcome_notes,
        )
        await cook_log_repository.create(db, cook)
        dto = recipe_mappers.to_cook_log_response(cook)
        return dto


async def list_cooks(
    db: AsyncSession,
    user_id: uuid.UUID,
    recipe_id: uuid.UUID,
    version_id: uuid.UUID | None = None,
) -> list[CookLogResponse] | None:
    recipe = await recipe_repository.get_by_id(db, recipe_id, user_id)
    if recipe is None:
        return None
    if version_id is not None:
        if not await recipe_version_repository.exists_for_recipe(db, version_id, recipe_id, user_id):
            return None
        cooks = await cook_log_repository.list_by_version(db, version_id, user_id)
    else:
        cooks = await cook_log_repository.list_by_recipe(db, recipe_id, user_id)
    return [recipe_mappers.to_cook_log_response(c) for c in cooks]


async def delete_cook(
    user_id: uuid.UUID, recipe_id: uuid.UUID, cook_id: uuid.UUID,
) -> bool:
    async with unit_of_work() as db:
        recipe = await recipe_repository.get_by_id(db, recipe_id, user_id)
        if recipe is None:
            return False
        cook = await cook_log_repository.get_by_id(db, cook_id, recipe_id, user_id)
        if cook is None:
            return False
        await cook_log_repository.delete(db, cook)
        return True

