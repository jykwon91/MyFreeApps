"""MyRecipes account-management services.

Account deletion is ``account_deletion_service.prepare_deletion``: every user-owned table references
``users.id`` with ``ON DELETE CASCADE``, and the daily Claude-call counters, which no foreign key reaches,
are removed there.

build_export: assembles a full per-user data export (profile, recipes with
all versions/ingredients/steps, cook logs, and the error reports sent while
signed in, without their stacks), soft-deleted rows included.
"""
from datetime import datetime, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.user_export import user_to_export_dict
from platform_shared.mappers.client_error_report_mapper import client_error_report_to_export_dict
from platform_shared.repositories import client_error_report_repo

from app.models.system.client_error_report import ClientErrorReport
from app.models.user.user import User
from app.repositories.recipe import (
    cook_log_repository,
    recipe_repository,
    recipe_version_repository,
)
from app.services.user import export_mappers


async def build_export(db: AsyncSession, user: User) -> dict:
    """Assemble the full data export for ``user``.

    Includes profile metadata, every recipe with all of its versions
    (ingredients, steps, change notes) and the user's cook logs. Soft-deleted
    recipes are still stored, so they are exported too, marked by their
    ``deleted_at`` (cook logs carry ``recipe_deleted_at``). Never includes
    hashed_password, TOTP secret, or recovery codes -- the mappers emit
    whitelisted columns only.
    """
    recipes = await recipe_repository.list_all_by_user(db, user.id)
    versions = await recipe_version_repository.list_all_by_user(db, user.id)
    version_ids = [v.id for v in versions]
    ingredients = await recipe_version_repository.get_ingredients_for_versions(db, version_ids)
    steps = await recipe_version_repository.get_steps_for_versions(db, version_ids)
    cook_logs = await cook_log_repository.list_all_by_user(db, user.id)
    client_error_reports = await client_error_report_repo.list_for_user(db, ClientErrorReport, user.id)

    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "user": user_to_export_dict(user),
        "recipes": export_mappers.recipes_to_export_list(recipes, versions, ingredients, steps),
        "cook_logs": export_mappers.cook_logs_to_export_list(cook_logs, recipes, versions),
        # The errors the user's phone and browser reported while signed in; their stacks are left out.
        "client_error_reports": [client_error_report_to_export_dict(r) for r in client_error_reports],
    }
