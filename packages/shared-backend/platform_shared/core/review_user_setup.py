"""What a single-user store app supplies to the shared review-account commands."""
from __future__ import annotations

import uuid
from collections.abc import Awaitable, Callable
from contextlib import AbstractAsyncContextManager
from dataclasses import dataclass
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.core.review_user_model import ReviewUserModel
from platform_shared.core.review_user_row import ReviewUserRow
from platform_shared.db.models.review_account import ReviewAccountMixin
from platform_shared.services.prepare_deletion import PrepareDeletion


@dataclass(frozen=True)
class ReviewUserSetup:
    """The app's pieces; the commands themselves are ``platform_shared.services.review_user_service``.

    ``operator_email`` is a callable so the commands read ``SEED_USER_EMAIL`` when they run, not at import.
    """

    user_model: ReviewUserModel
    # The app's own ``ReviewAccount`` (``ReviewAccountMixin``), whose foreign key names its user table.
    review_account_model: type[ReviewAccountMixin]
    unit_of_work: Callable[[], AbstractAsyncContextManager[AsyncSession]]
    new_session: Callable[[], AbstractAsyncContextManager[AsyncSession]]
    operator_email: Callable[[], str]
    find_user_by_email_ci: Callable[[AsyncSession, str], Awaitable[ReviewUserRow | None]]
    # Creates the verified, non-superuser account through the app's user manager (so the password policy
    # runs), flushing without committing, and returns it. The service marks and commits.
    create_user: Callable[[AsyncSession, str, str], Awaitable[ReviewUserRow]]
    # Inserts the account's sample data; idempotent, since create runs again on an existing account.
    seed_sample_data: Callable[[AsyncSession, uuid.UUID], Awaitable[None]]
    prepare_deletion: PrepareDeletion
