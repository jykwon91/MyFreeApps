"""The reviewer account Apple's App Review signs in with: create, switch off or on, delete.

The commands are the shared ones (``platform_shared.services.review_user_service``); this binds them to
MyFoodLog: its user manager, its database, its account deletion, and the sample place, visit and dish it
seeds. Run by the CLI (``python -m app.cli``) on the server, never over HTTP.

The sample data is inserted with fixed client ids, so running create again adds nothing. The account's place
lookups and extraction calls are capped per day at the lower review caps (see food_log.daily_cap_service).
"""
import uuid
from datetime import datetime, timedelta, timezone

from platform_shared.core.review_user_setup import ReviewUserSetup
from platform_shared.services.review_user_service import ReviewUserService
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user.review_account import ReviewAccount
from app.core.config import settings
from app.core.dish_source import DishSource
from app.core.place_provider import PlaceProvider
from app.core.review_sample_data import (
    REVIEW_DISH_CLIENT_ID,
    REVIEW_DISH_NAME,
    REVIEW_PLACE_CLIENT_ID,
    REVIEW_PLACE_LAT,
    REVIEW_PLACE_LNG,
    REVIEW_PLACE_NAME,
    REVIEW_VISIT_CLIENT_ID,
    REVIEW_VISIT_NOTES,
)
from app.db.session import AsyncSessionLocal, unit_of_work
from app.models.user.user import User
from app.repositories.food_log import dish_repository, place_repository, visit_repository
from app.repositories.user import user_repo
from app.schemas.user.user_base import UserCreate
from app.services.user import account_service, review_user_manager

_SAMPLE_TZ = "America/New_York"


async def _create_user(db: AsyncSession, email: str, password: str) -> User:
    return await review_user_manager.build(db).create(
        UserCreate(email=email, password=password, is_verified=True, display_name="App Review"),
    )


async def _seed_sample_data(db: AsyncSession, user_id: uuid.UUID) -> None:
    place, _ = await place_repository.insert_idempotent(
        db,
        {
            "id": uuid.uuid4(),
            "user_id": user_id,
            "client_id": REVIEW_PLACE_CLIENT_ID,
            "provider": PlaceProvider.MANUAL.value,
            "provider_ref": None,
            "name": REVIEW_PLACE_NAME,
            "address": None,
            "cuisine": "cafe",
            "lat": REVIEW_PLACE_LAT,
            "lng": REVIEW_PLACE_LNG,
        },
    )
    arrived = datetime.now(timezone.utc) - timedelta(days=1)
    visit, _ = await visit_repository.insert_idempotent(
        db,
        {
            "id": uuid.uuid4(),
            "user_id": user_id,
            "place_id": place.id,
            "client_id": REVIEW_VISIT_CLIENT_ID,
            "visited_at": arrived,
            "local_tz": _SAMPLE_TZ,
            "left_at": arrived + timedelta(hours=1),
            "reaction": "loved",
            "would_return": True,
            "notes": REVIEW_VISIT_NOTES,
        },
    )
    await dish_repository.insert_idempotent(
        db,
        {
            "id": uuid.uuid4(),
            "user_id": user_id,
            "visit_id": visit.id,
            "client_id": REVIEW_DISH_CLIENT_ID,
            "name": REVIEW_DISH_NAME,
            "reaction": "loved",
            "order_again": True,
            "source": DishSource.MANUAL.value,
        },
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
        seed_sample_data=_seed_sample_data,
        prepare_deletion=account_service.prepare_deletion,
    ),
)

create_review_user = service.create_review_user
disable_review_user = service.disable_review_user
enable_review_user = service.enable_review_user
delete_review_user = service.delete_review_user
