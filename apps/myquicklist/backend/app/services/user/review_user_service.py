"""The reviewer account Apple's App Review signs in with: create, switch off or on, delete.

The commands are the shared ones (``platform_shared.services.review_user_service``); this binds them
to MyQuickList: its user manager, its database, its account deletion, and the sample notes it seeds.
Run by the CLI (``python -m app.cli``) on the server, never over HTTP.

The account's sample notes are inserted already sorted with fixed client ids, so running create again
adds nothing and makes no categorizer call. Its categorizer calls are capped per day
(``REVIEW_USER_DAILY_CAP``, see categorizer.daily_cap_service).
"""
import uuid
from datetime import datetime, timedelta, timezone

from platform_shared.core.review_user_setup import ReviewUserSetup
from platform_shared.services.review_user_service import ReviewUserService
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.review_account import ReviewAccount
from app.core.config import settings
from app.core.review_sample_entries import REVIEW_SAMPLE_ENTRIES
from app.db.session import AsyncSessionLocal, unit_of_work
from app.mappers import entry_mapper, quick_list_mapper
from app.models.user.user import User
from app.repositories.quick_list import entry_repository, quick_list_repository
from app.repositories.user import user_repo
from app.schemas.user.user_base import UserCreate
from app.services.user import account_service, review_user_manager


async def _create_user(db: AsyncSession, email: str, password: str) -> User:
    return await review_user_manager.build(db).create(
        UserCreate(email=email, password=password, is_verified=True, display_name="App Review"),
    )


async def _seed_sample_entries(db: AsyncSession, user_id: uuid.UUID) -> None:
    await quick_list_repository.ensure_seeded(db, user_id, quick_list_mapper.starter_rows(user_id))
    list_ids = {row.name: row.id for row in await quick_list_repository.list_for_user(db, user_id)}
    now = datetime.now(timezone.utc)
    for position, sample in enumerate(REVIEW_SAMPLE_ENTRIES):
        captured_at = now - timedelta(minutes=position + 1)
        await entry_repository.insert_idempotent(
            db, entry_mapper.sample_entry_values(user_id, list_ids[sample.list_name], sample, captured_at),
        )


service = ReviewUserService(
    ReviewUserSetup(
        user_model=User,
        review_account_model=ReviewAccount,
        unit_of_work=unit_of_work,
        new_session=AsyncSessionLocal,
        operator_email=lambda: settings.seed_user_email,
        find_user_by_email_ci=user_repo.get_by_email_ci,
        create_user=_create_user,
        seed_sample_data=_seed_sample_entries,
        prepare_deletion=account_service.prepare_deletion,
    ),
)

create_review_user = service.create_review_user
disable_review_user = service.disable_review_user
enable_review_user = service.enable_review_user
delete_review_user = service.delete_review_user
