"""The reviewer account Apple's App Review signs in with: create, switch off or on, delete.

Run by the CLI (``python -m app.cli``) on the server, never over HTTP. Every command refuses the
operator (``SEED_USER_EMAIL``), any superuser and any ordinary account: only a user with a
``review_account`` row (written here, at creation) can be disabled, enabled or deleted, and
the repository queries behind them require it too.

The account is a non-superuser: verified, no 2FA, the default role. Its sample notes are
inserted already sorted with fixed client ids, so running create again adds nothing and makes
no categorizer call. Its categorizer calls are capped per day (``REVIEW_USER_DAILY_CAP``, see
categorizer.daily_cap_service). Deletion is the shared one the in-app delete runs, so the
``ACCOUNT_DELETED`` event is written and the audit history erased.
"""
import logging
import uuid
from datetime import datetime, timedelta, timezone

from platform_shared.core.account_deleted_by import AccountDeletedBy
from platform_shared.services.account_deletion import delete_account_and_erase_history
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.review_sample_entries import REVIEW_SAMPLE_ENTRIES
from app.core.review_user_not_found_error import ReviewUserNotFoundError
from app.core.review_user_outcome import ReviewUserOutcome
from app.core.review_user_refused_error import ReviewUserRefusedError
from app.db.session import AsyncSessionLocal, unit_of_work
from app.mappers import entry_mapper, quick_list_mapper
from app.models.user.user import User
from app.repositories.quick_list import entry_repository, quick_list_repository
from app.repositories.user import review_account_repo, user_repo
from app.schemas.user.user_base import UserCreate
from app.services.user import account_service, review_user_manager

logger = logging.getLogger(__name__)


def _normalized(email: str) -> str:
    return email.strip().lower()


async def _existing_review_user(db: AsyncSession, email: str) -> User | None:
    """The review account with this email, or None when no account has it.

    Raises ``ReviewUserRefusedError`` when the address is the operator's or belongs to a
    superuser or to an account that is not a review account.
    """
    seed_email = _normalized(settings.seed_user_email)
    if seed_email and email == seed_email:
        raise ReviewUserRefusedError("That is the operator's address; review commands never touch it.")
    user = await user_repo.get_by_email_ci(db, email)
    if user is None:
        return None
    if user.is_superuser:
        raise ReviewUserRefusedError("That account is a superuser; review commands never touch it.")
    if not await review_account_repo.is_review_account(db, user.id):
        raise ReviewUserRefusedError("That account is not a review account; review commands never touch it.")
    return user


async def _require_review_user(db: AsyncSession, email: str) -> User:
    user = await _existing_review_user(db, email)
    if user is None:
        raise ReviewUserNotFoundError("No review account has that email.")
    return user


async def create_review_user(email: str, password: str) -> ReviewUserOutcome:
    """Create the review account and its sample notes, or find it already there.

    The password goes through the app's password policy (``InvalidPasswordException`` on a weak or
    breached one). An existing account keeps its password and its on/off state; its sample notes
    are topped up. Raises ``ReviewUserRefusedError`` for the operator or any non-review account.
    """
    email = _normalized(email)
    async with unit_of_work() as db:
        existing = await _existing_review_user(db, email)
    if existing is not None:
        user_id, outcome = existing.id, ReviewUserOutcome.EXISTS if existing.is_active else ReviewUserOutcome.EXISTS_DISABLED
    else:
        # One transaction for the account and its marker: the manager's database only flushes, so
        # a failure before the commit leaves neither behind.
        async with AsyncSessionLocal() as session:
            created = await review_user_manager.build(session).create(
                UserCreate(email=email, password=password, is_verified=True, display_name="App Review"),
            )
            await review_account_repo.mark(session, created.id)
            await session.commit()
            user_id, outcome = created.id, ReviewUserOutcome.CREATED
    async with unit_of_work() as db:
        await _seed_sample_entries(db, user_id)
    logger.info("review user %s: user_id=%s", outcome.value, user_id)
    return outcome


async def disable_review_user(email: str) -> None:
    """Switch the account off: it can no longer sign in or refresh a session."""
    await _set_active(email, active=False)


async def enable_review_user(email: str) -> None:
    await _set_active(email, active=True)


async def _set_active(email: str, *, active: bool) -> None:
    async with unit_of_work() as db:
        user = await _require_review_user(db, _normalized(email))
        if not await review_account_repo.set_active(db, user.id, active=active):
            raise ReviewUserNotFoundError("No review account has that email.")


async def delete_review_user(email: str) -> None:
    """Delete the account with its lists, notes, corrections, sessions, error reports and daily counter."""
    async with unit_of_work() as db:
        user = await _require_review_user(db, _normalized(email))
        await delete_account_and_erase_history(
            db,
            user,
            account_service.prepare_deletion,
            request=None,
            # No signed-in actor at the server console, so the account's own id fills the actor slot.
            deleted_by=AccountDeletedBy.OPERATOR_CLI,
            actor_id=user.id,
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
