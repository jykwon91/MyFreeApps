"""The reviewer account Apple's App Review signs in with: create, switch off, delete.

Run by the CLI (``python -m app.cli``) on the server, never over HTTP. Every command refuses
the operator (``SEED_USER_EMAIL``) and any superuser, and the repository queries behind
disable and delete exclude superusers too, so a wrong email can never reach the owner.

The account is an ordinary non-superuser: verified, no 2FA, the default role. Its sample
notes are inserted already sorted with fixed client ids, so running create again adds
nothing and makes no categorizer call. Its categorizer calls are capped per day
(``REVIEW_USER_DAILY_CAP``, see categorizer.daily_cap_service).
"""
import logging
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.review_sample_entries import REVIEW_SAMPLE_ENTRIES
from app.core.review_user_not_found_error import ReviewUserNotFoundError
from app.core.review_user_refused_error import ReviewUserRefusedError
from app.db.session import AsyncSessionLocal, unit_of_work
from app.mappers import entry_mapper, quick_list_mapper
from app.repositories.quick_list import entry_repository, quick_list_repository
from app.repositories.user import user_repo
from app.schemas.user.user_base import UserCreate
from app.services.categorizer import daily_cap_service
from app.services.user import review_user_manager

logger = logging.getLogger(__name__)


def _normalized(email: str) -> str:
    return email.strip().lower()


async def _refuse_operator_or_superuser(db: AsyncSession, email: str) -> None:
    seed_email = _normalized(settings.seed_user_email)
    if seed_email and email == seed_email:
        raise ReviewUserRefusedError("That is the operator's address; review commands never touch it.")
    existing = await user_repo.get_by_email_ci(db, email)
    if existing is not None and existing.is_superuser:
        raise ReviewUserRefusedError("That account is a superuser; review commands never touch it.")


async def create_review_user(email: str, password: str) -> bool:
    """Create the review account and its sample notes; returns False if the account already existed.

    The password goes through the app's password policy (``InvalidPasswordException`` on a weak or
    breached one). An existing account keeps its password; its sample notes are topped up.
    Raises ``ReviewUserRefusedError`` for the operator or a superuser.
    """
    email = _normalized(email)
    async with unit_of_work() as db:
        await _refuse_operator_or_superuser(db, email)
        user = await user_repo.get_non_superuser_by_email(db, email)
    created = user is None
    if user is None:
        # The manager commits its own session, so it gets one apart from the unit of work.
        async with AsyncSessionLocal() as session:
            user = await review_user_manager.build(session).create(
                UserCreate(email=email, password=password, is_verified=True, display_name="App Review"),
            )
    async with unit_of_work() as db:
        await _seed_sample_entries(db, user.id)
    logger.info("review user %s: user_id=%s", "created" if created else "already existed", user.id)
    return created


async def disable_review_user(email: str) -> None:
    """Switch the account off: it can no longer sign in or refresh a session."""
    email = _normalized(email)
    async with unit_of_work() as db:
        await _refuse_operator_or_superuser(db, email)
        if not await user_repo.set_non_superuser_active(db, email, active=False):
            raise ReviewUserNotFoundError("No review account has that email.")


async def delete_review_user(email: str) -> None:
    """Delete the account with its lists, notes, corrections, sessions, error reports and daily counter."""
    email = _normalized(email)
    async with unit_of_work() as db:
        await _refuse_operator_or_superuser(db, email)
        user_id = await user_repo.delete_non_superuser(db, email)
        if user_id is None:
            raise ReviewUserNotFoundError("No review account has that email.")
        await daily_cap_service.delete_for_user(db, user_id)


async def _seed_sample_entries(db: AsyncSession, user_id: uuid.UUID) -> None:
    await quick_list_repository.ensure_seeded(db, user_id, quick_list_mapper.starter_rows(user_id))
    list_ids = {row.name: row.id for row in await quick_list_repository.list_for_user(db, user_id)}
    now = datetime.now(timezone.utc)
    for position, sample in enumerate(REVIEW_SAMPLE_ENTRIES):
        captured_at = now - timedelta(minutes=position + 1)
        await entry_repository.insert_idempotent(
            db, entry_mapper.sample_entry_values(user_id, list_ids[sample.list_name], sample, captured_at),
        )
