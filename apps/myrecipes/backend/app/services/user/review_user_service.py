"""The reviewer account Apple's App Review signs in with: create, switch off or on, delete.

The commands are the shared ones (``platform_shared.services.review_user_service``); this binds them to
MyRecipes: its user manager, its database, its account deletion, and the sample recipes it seeds. Run by the
CLI (``python -m app.cli``) on the server, never over HTTP.

The sample recipes are inserted with fixed ids, so running create again adds nothing. The account's Claude
calls are capped per day at ``REVIEW_USER_DAILY_CAP`` (see recipe.daily_cap_service). The operator address
the commands refuse is the boot-seeded platform admin, ``SEED_ADMIN_EMAIL``.
"""
import uuid

from platform_shared.core.review_user_setup import ReviewUserSetup
from platform_shared.services.review_user_service import ReviewUserService
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.review_account import ReviewAccount
from app.core.config import settings
from app.core.review_sample_data import REVIEW_SAMPLE_RECIPES
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.user.user import User
from app.repositories.recipe import recipe_repository, recipe_version_repository
from app.repositories.user import user_repo
from app.schemas.user.user_base import UserCreate
from app.services.recipe import review_sample_mapper
from app.services.user import account_deletion_service, review_user_manager


async def _create_user(db: AsyncSession, email: str, password: str) -> User:
    return await review_user_manager.build(db).create(
        UserCreate(email=email, password=password, is_verified=True, display_name="App Review"),
    )


async def _seed_sample_recipes(db: AsyncSession, user_id: uuid.UUID) -> None:
    for sample in REVIEW_SAMPLE_RECIPES:
        if await recipe_repository.exists_by_id(db, sample.recipe_id):
            continue
        await recipe_repository.create(db, review_sample_mapper.sample_recipe(user_id, sample))
        await recipe_version_repository.create(db, review_sample_mapper.sample_version(user_id, sample))
        await recipe_version_repository.add_ingredients(db, review_sample_mapper.sample_ingredients(sample))
        await recipe_version_repository.add_steps(db, review_sample_mapper.sample_steps(sample))


service = ReviewUserService(
    ReviewUserSetup(
        user_model=User,
        review_account_model=ReviewAccount,
        unit_of_work=unit_of_work,
        new_session=AsyncSessionLocal,
        operator_email=lambda: settings.seed_admin_email,
        find_user_by_email_ci=user_repo.get_by_email_ci,
        create_user=_create_user,
        seed_sample_data=_seed_sample_recipes,
        prepare_deletion=account_deletion_service.prepare_deletion,
    ),
)

create_review_user = service.create_review_user
disable_review_user = service.disable_review_user
enable_review_user = service.enable_review_user
delete_review_user = service.delete_review_user
