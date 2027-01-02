"""The reviewer account Apple's App Review signs in with: create, switch off or on, delete.

Run by an app's CLI (``python -m app.cli``, see ``platform_shared.cli.review_user_commands``) on the
server, never over HTTP. Every command refuses the operator (``SEED_USER_EMAIL``), any superuser and
any ordinary account: only a user with a ``review_account`` row (written here, at creation) can be
disabled, enabled or deleted, and the repository queries behind them require it too.

The account is a non-superuser: verified, no 2FA, the default role. Its sample data is inserted
idempotently, so running create again adds nothing. Deletion is the shared one the in-app delete runs,
so the ``ACCOUNT_DELETED`` event is written and the audit history erased.
"""
from __future__ import annotations

import logging

from sqlalchemy.ext.asyncio import AsyncSession
from starlette.background import BackgroundTask

from platform_shared.core.account_deleted_by import AccountDeletedBy
from platform_shared.core.review_user_not_found_error import ReviewUserNotFoundError
from platform_shared.core.review_user_outcome import ReviewUserOutcome
from platform_shared.core.review_user_refused_error import ReviewUserRefusedError
from platform_shared.core.review_user_row import ReviewUserRow
from platform_shared.core.review_user_setup import ReviewUserSetup
from platform_shared.repositories import review_account_repo
from platform_shared.services.account_deletion import delete_account_and_erase_history

logger = logging.getLogger(__name__)


def _normalized(email: str) -> str:
    return email.strip().lower()


class ReviewUserService:
    """The four review-account commands, bound to one app's ``ReviewUserSetup``."""

    def __init__(self, setup: ReviewUserSetup) -> None:
        self._setup = setup

    async def _existing_review_user(self, db: AsyncSession, email: str) -> ReviewUserRow | None:
        """The review account with this email, or None when no account has it.

        Raises ``ReviewUserRefusedError`` when the address is the operator's or belongs to a
        superuser or to an account that is not a review account.
        """
        operator_email = _normalized(self._setup.operator_email())
        if operator_email and email == operator_email:
            raise ReviewUserRefusedError("That is the operator's address; review commands never touch it.")
        user = await self._setup.find_user_by_email_ci(db, email)
        if user is None:
            return None
        if user.is_superuser:
            raise ReviewUserRefusedError("That account is a superuser; review commands never touch it.")
        if not await review_account_repo.is_review_account(db, self._setup.review_account_model, user.id):
            raise ReviewUserRefusedError("That account is not a review account; review commands never touch it.")
        return user

    async def _require_review_user(self, db: AsyncSession, email: str) -> ReviewUserRow:
        user = await self._existing_review_user(db, email)
        if user is None:
            raise ReviewUserNotFoundError("No review account has that email.")
        return user

    async def create_review_user(self, email: str, password: str) -> ReviewUserOutcome:
        """Create the review account and its sample data, or find it already there.

        The password goes through the app's password policy (``InvalidPasswordException`` on a weak or
        breached one). An existing account keeps its password and its on/off state; its sample data is
        topped up. Raises ``ReviewUserRefusedError`` for the operator or any non-review account.
        """
        setup = self._setup
        email = _normalized(email)
        async with setup.unit_of_work() as db:
            existing = await self._existing_review_user(db, email)
        if existing is not None:
            user_id = existing.id
            outcome = ReviewUserOutcome.EXISTS if existing.is_active else ReviewUserOutcome.EXISTS_DISABLED
        else:
            # One transaction for the account and its marker: ``create_user`` only flushes, so a
            # failure before the commit leaves neither behind.
            async with setup.new_session() as session:
                created = await setup.create_user(session, email, password)
                await review_account_repo.mark(session, setup.review_account_model, created.id)
                await session.commit()
                user_id, outcome = created.id, ReviewUserOutcome.CREATED
        async with setup.unit_of_work() as db:
            await setup.seed_sample_data(db, user_id)
        logger.info("review user %s: user_id=%s", outcome.value, user_id)
        return outcome

    async def disable_review_user(self, email: str) -> None:
        """Switch the account off: it can no longer sign in or refresh a session."""
        await self._set_active(email, active=False)

    async def enable_review_user(self, email: str) -> None:
        await self._set_active(email, active=True)

    async def _set_active(self, email: str, *, active: bool) -> None:
        async with self._setup.unit_of_work() as db:
            user = await self._require_review_user(db, _normalized(email))
            switched = await review_account_repo.set_active(
                db, self._setup.review_account_model, user.id, active=active, user_model=self._setup.user_model,
            )
            if not switched:
                raise ReviewUserNotFoundError("No review account has that email.")

    async def delete_review_user(self, email: str) -> None:
        """Delete the account with everything it owns; stored files go after the commit."""
        async with self._setup.unit_of_work() as db:
            user = await self._require_review_user(db, _normalized(email))
            after_commit = await delete_account_and_erase_history(
                db,
                user,
                self._setup.prepare_deletion,
                request=None,
                # No signed-in actor at the server console, so the account's own id fills the actor slot.
                deleted_by=AccountDeletedBy.OPERATOR_CLI,
                actor_id=user.id,
            )
        if after_commit is not None:
            # What the HTTP delete routes hand to ``BackgroundTasks``: it awaits an async callable
            # (a function, a partial, or an object with ``async def __call__``) and runs a sync one in a thread.
            await BackgroundTask(after_commit)()
