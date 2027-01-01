"""A password reset leaves two-step sign-in on; a recovery code is the way back in without the phone.

A reset also lifts the failed-sign-in lockout, but only for an account without 2FA. The
password, lockout, reset and code checks are the real ones, and each request gets its own
database session as in the app; only the breached-password lookup and the IP limits are off.

Needs Postgres, because SQLite drops the timezone a lockout is compared with: set
``MBK_TEST_POSTGRES_URL`` to an asyncpg URL of a database migrated with
``alembic upgrade head``. Skipped otherwise. Rows are committed, so they are deleted again.
"""
import hashlib
import uuid
from collections.abc import AsyncGenerator
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import pyotp
import pytest
import pytest_asyncio
from fastapi_users.db import SQLAlchemyUserDatabase
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core import rate_limit
from app.core.auth import UserManager
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.main import app
from app.models.user.user import User
from app.services.user import totp_service
from platform_shared.db.models.auth_event import AuthEvent
from platform_shared.services.totp_service import generate_recovery_codes
from platform_shared.testing.factories import hash_test_password
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

_PASSWORD = "correct-password"
_NEW_PASSWORD = "a-brand-new-password"
_ROUTES = ["/auth/totp/login", "/auth/mobile/login"]


pytestmark = requires_postgres


@pytest_asyncio.fixture()
async def sessions() -> AsyncGenerator[async_sessionmaker[AsyncSession], None]:
    engine = create_async_engine(POSTGRES_URL or "")
    try:
        # The app's own get_db and units of work, on this database.
        with patch.dict(AsyncSessionLocal.kw, {"bind": engine}):
            yield async_sessionmaker(engine, expire_on_commit=False)
    finally:
        await engine.dispose()


@pytest_asyncio.fixture()
async def db(sessions: async_sessionmaker[AsyncSession]) -> AsyncGenerator[AsyncSession, None]:
    """A session for arranging and reading rows. The users it made are deleted afterwards."""
    async with sessions() as session:
        yield session
        made = session.info.get("user_ids", [])
        await session.rollback()
        await session.execute(delete(AuthEvent).where(AuthEvent.user_id.in_(made)))
        await session.execute(delete(User).where(User.id.in_(made)))
        await session.commit()


@pytest_asyncio.fixture()
async def client() -> AsyncGenerator[AsyncClient, None]:
    async def _unlimited() -> None:
        return None

    app.dependency_overrides[rate_limit.check_login_rate_limit] = _unlimited
    app.dependency_overrides[rate_limit.check_totp_rate_limit] = _unlimited
    with patch.object(settings, "hibp_enabled", False):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            yield ac
    app.dependency_overrides.clear()


async def _user_with_lost_phone(db: AsyncSession) -> tuple[User, list[str]]:
    user_id = uuid.uuid4()
    codes = generate_recovery_codes()
    user = User(
        id=user_id,
        email=f"lost-phone-{user_id.hex[:8]}@example.com",
        hashed_password=hash_test_password(_PASSWORD),
        is_active=True,
        is_superuser=False,
        is_verified=True,
        totp_enabled=True,
        totp_secret=totp_service._encrypt(pyotp.random_base32(), user_id),
        totp_recovery_codes=totp_service._encrypt(",".join(codes), user_id),
    )
    db.add(user)
    await db.commit()
    db.info.setdefault("user_ids", []).append(user_id)
    return user, codes


@pytest.mark.asyncio
@pytest.mark.parametrize("route", _ROUTES)
@pytest.mark.parametrize("typed", [str.upper, str.lower])
async def test_a_recovery_code_signs_in_once(client: AsyncClient, db: AsyncSession, route: str, typed) -> None:
    user, codes = await _user_with_lost_phone(db)
    body = {"email": user.email, "password": _PASSWORD, "totp_code": typed(codes[0])}

    first = await client.post(route, json=body)
    assert first.status_code == 200, first.text
    token = first.json()["access_token"]
    me = await client.get("/users/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == user.email

    second = await client.post(route, json=body)
    assert second.status_code == 401
    assert second.json()["detail"] == "invalid_totp"


async def _reset_password(client: AsyncClient, db: AsyncSession, user: User) -> None:
    sent: list[str] = []

    async def capture(_user: User, token: str, _request: object = None) -> None:
        sent.append(token)

    manager = UserManager(SQLAlchemyUserDatabase(db, User))
    manager.on_after_forgot_password = capture  # type: ignore[method-assign]
    await manager.forgot_password(user)
    await db.commit()
    response = await client.post("/auth/reset-password", json={"token": sent[0], "password": _NEW_PASSWORD})
    assert response.status_code == 200, response.text
    await db.refresh(user)


async def _fail_sign_ins(db: AsyncSession, user: User, *, locked: bool) -> None:
    now = datetime.now(timezone.utc)
    user.failed_login_count = 5 if locked else 3
    user.last_failed_login_at = now
    user.locked_until = now + timedelta(hours=1) if locked else None
    await db.commit()


@pytest.mark.asyncio
@pytest.mark.parametrize("route", _ROUTES)
@pytest.mark.parametrize("locked", [True, False], ids=["locked", "not locked"])
async def test_a_reset_leaves_2fa_on(client: AsyncClient, db: AsyncSession, route: str, locked: bool) -> None:
    user, codes = await _user_with_lost_phone(db)
    enrolled = (user.totp_secret, user.totp_recovery_codes)
    await _fail_sign_ins(db, user, locked=locked)

    await _reset_password(client, db, user)

    assert user.totp_enabled
    assert (user.totp_secret, user.totp_recovery_codes) == enrolled
    body = {"email": user.email, "password": _NEW_PASSWORD}
    with_code = await client.post(route, json={**body, "totp_code": codes[0]})
    if locked:
        await db.refresh(user)
        assert user.failed_login_count == 5
        assert with_code.status_code == 429
        user.locked_until = datetime.now(timezone.utc) - timedelta(seconds=1)
        await db.commit()
        assert (await client.post(route, json={**body, "totp_code": codes[0]})).status_code == 200
        return
    assert with_code.status_code == 200, with_code.text
    assert (await client.post(route, json=body)).json() == {"detail": "totp_required"}


@pytest.mark.asyncio
@pytest.mark.parametrize("route", _ROUTES)
@pytest.mark.parametrize("locked", [True, False], ids=["locked", "not locked"])
async def test_without_2fa_a_reset_lifts_the_lockout(
    client: AsyncClient, db: AsyncSession, route: str, locked: bool,
) -> None:
    user, _ = await _user_with_lost_phone(db)
    user.totp_enabled = False
    user.totp_secret = user.totp_recovery_codes = None
    await _fail_sign_ins(db, user, locked=locked)

    await _reset_password(client, db, user)

    assert (user.failed_login_count, user.locked_until) == (0, None)
    response = await client.post(route, json={"email": user.email, "password": _NEW_PASSWORD})
    assert response.status_code == 200, response.text
    assert response.json()["access_token"]


@pytest.mark.asyncio
@pytest.mark.parametrize("route", _ROUTES)
async def test_after_a_reset_a_lost_authenticator_can_be_replaced(
    client: AsyncClient, db: AsyncSession, route: str,
) -> None:
    user, codes = await _user_with_lost_phone(db)
    await _reset_password(client, db, user)
    signed_in = await client.post(
        route, json={"email": user.email, "password": _NEW_PASSWORD, "totp_code": codes[0]},
    )
    assert signed_in.status_code == 200, signed_in.text
    headers = {"Authorization": f"Bearer {signed_in.json()['access_token']}"}

    off = await client.post("/auth/totp/disable", json={"code": codes[1]}, headers=headers)

    assert off.status_code == 200, off.text
    headers = {"Authorization": f"Bearer {off.json()['access_token']}"}
    setup = await client.post("/auth/totp/setup", json={"password": _NEW_PASSWORD}, headers=headers)
    assert setup.status_code == 200, setup.text
    code = pyotp.TOTP(setup.json()["secret"], digest=hashlib.sha256).now()
    on = await client.post("/auth/totp/verify", json={"code": code}, headers=headers)
    assert on.status_code == 200, on.text
    assert set(on.json()["recovery_codes"]).isdisjoint(codes)
    await db.refresh(user)
    assert user.totp_enabled
