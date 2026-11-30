"""Concurrent wrong guesses can't pass the welcome-manual guess limits.

Every guess on a manual takes the manual's row lock before it reads, creates or
bumps the counts, so a burst of guesses is counted one at a time. Without the
lock, guesses read the same count (or race to insert the visitor's first row)
and more wrong PINs get checked than the limits allow: past
``SHARE_UNLOCK_MAX_ATTEMPTS`` for one network, or past the manual's freeze cap
for many networks together.

SQLite can't lock rows, so this needs Postgres: set ``MBK_TEST_POSTGRES_URL`` to
an asyncpg URL of a database migrated with ``alembic upgrade head``. Skipped
otherwise. The guesses must commit on separate connections, so the rows are
committed and deleted again at the end.
"""
import asyncio
import os
import secrets
import uuid
from collections.abc import AsyncIterator, Callable
from contextlib import AbstractAsyncContextManager, asynccontextmanager
from dataclasses import dataclass
from unittest.mock import AsyncMock, patch

import pytest
from fastapi import HTTPException
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from platform_shared.core.tracked_task import drain_tracked

from app.core.security import guide_unlock_network_digest
from app.core.welcome_manual_constants import SHARE_FREEZE_AFTER_FAILURES, SHARE_UNLOCK_MAX_ATTEMPTS
from app.models.organization.organization import Organization
from app.models.user.user import User
from app.models.welcome_manuals.welcome_manual import WelcomeManual
from app.models.welcome_manuals.welcome_manual_unlock_attempt import WelcomeManualUnlockAttempt
from app.services.welcome_manuals import welcome_manual_share_service
from platform_shared.testing.audit_erasure import TEST_ACCOUNT_PASSWORD_HASH

POSTGRES_URL = os.environ.get("MBK_TEST_POSTGRES_URL")
NETWORK = "2001:db8:1:2::/64"
EXTRA_GUESSES = 3
CONCURRENT_NETWORKS = 10

pytestmark = pytest.mark.skipif(not POSTGRES_URL, reason="MBK_TEST_POSTGRES_URL isn't set")

UnitOfWork = Callable[[], AbstractAsyncContextManager[AsyncSession]]


@dataclass(frozen=True)
class SharedManual:
    unit_of_work: UnitOfWork
    manual_id: uuid.UUID
    token: str


@asynccontextmanager
async def _shared_manual(*, share_pin: str, failed_unlock_count: int = 0) -> AsyncIterator[SharedManual]:
    """A committed shared manual, with the service's ``unit_of_work`` on its own
    connections; everything is deleted again afterwards."""
    engine = create_async_engine(POSTGRES_URL or "", pool_size=CONCURRENT_NETWORKS)
    sessions = async_sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def unit_of_work() -> AsyncIterator[AsyncSession]:
        async with sessions() as session, session.begin():
            yield session

    user_id, org_id, manual_id = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    token = secrets.token_urlsafe(24)
    try:
        async with unit_of_work() as db:
            db.add(User(
                id=user_id,
                email=f"pinlock-{uuid.uuid4().hex[:8]}@example.com",
                hashed_password=TEST_ACCOUNT_PASSWORD_HASH,
                is_active=True,
                is_superuser=False,
                is_verified=True,
                totp_enabled=False,
            ))
            await db.flush()
            db.add(Organization(id=org_id, name="Pin lock check", created_by=user_id))
            await db.flush()
            db.add(WelcomeManual(
                id=manual_id, organization_id=org_id, user_id=user_id,
                title="Cabin Guide", share_token=token, share_pin=share_pin,
                failed_unlock_count=failed_unlock_count,
            ))
        with patch.object(welcome_manual_share_service, "unit_of_work", unit_of_work):
            yield SharedManual(unit_of_work, manual_id, token)
    finally:
        async with unit_of_work() as db:
            # The manual and its attempt rows cascade from the organization.
            await db.execute(delete(Organization).where(Organization.id == org_id))
            await db.execute(delete(User).where(User.id == user_id))
        await engine.dispose()


async def _guess(token: str, pin: str, network: str) -> str:
    try:
        await welcome_manual_share_service.unlock_public(token, pin, network)
    except welcome_manual_share_service.IncorrectPinError:
        return "wrong"
    except welcome_manual_share_service.ShareFrozenError:
        return "frozen"
    except HTTPException as exc:
        return str(exc.status_code)
    return "unlocked"


async def test_concurrent_wrong_guesses_from_one_visitor_stop_at_the_limit() -> None:
    async with _shared_manual(share_pin="123456") as shared:
        outcomes = await asyncio.gather(
            *(_guess(shared.token, "000000", NETWORK) for _ in range(SHARE_UNLOCK_MAX_ATTEMPTS + EXTRA_GUESSES)),
        )
        async with shared.unit_of_work() as db:
            attempt = (await db.execute(
                select(WelcomeManualUnlockAttempt).where(WelcomeManualUnlockAttempt.manual_id == shared.manual_id),
            )).scalar_one()

    assert sorted(outcomes) == sorted(["wrong"] * SHARE_UNLOCK_MAX_ATTEMPTS + ["429"] * EXTRA_GUESSES)
    assert attempt.network_hmac == guide_unlock_network_digest(NETWORK)
    assert attempt.misses_since_success == SHARE_UNLOCK_MAX_ATTEMPTS
    assert attempt.locked_until is not None


async def test_concurrent_wrong_guesses_from_many_networks_stop_at_the_freeze() -> None:
    """Each network is far inside its own lockout, so only the manual's count
    stops them: exactly as many wrong PINs as the cap leaves are checked, and the
    host is emailed once."""
    left_before_freeze = 3
    send = AsyncMock(return_value=True)
    async with _shared_manual(
        share_pin="123456", failed_unlock_count=SHARE_FREEZE_AFTER_FAILURES - left_before_freeze,
    ) as shared:
        with patch.object(welcome_manual_share_service, "send_share_frozen_email", send):
            outcomes = await asyncio.gather(
                *(_guess(shared.token, "000000", f"198.51.100.{i}") for i in range(CONCURRENT_NETWORKS)),
            )
            await drain_tracked()
        async with shared.unit_of_work() as db:
            manual = (await db.execute(
                select(WelcomeManual).where(WelcomeManual.id == shared.manual_id),
            )).scalar_one()

    assert sorted(outcomes) == sorted(
        ["wrong"] * left_before_freeze + ["frozen"] * (CONCURRENT_NETWORKS - left_before_freeze),
    )
    assert manual.failed_unlock_count == SHARE_FREEZE_AFTER_FAILURES
    assert manual.share_frozen_at is not None
    send.assert_awaited_once()
    assert send.await_args.kwargs["manual_id"] == shared.manual_id
