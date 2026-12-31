"""What sign-up, verification, password reset and data export write is really saved.

The request's session is never committed for the route (``get_db`` only closes it), so a
row added or flushed on it is dropped. Each request here gets its own session as in the
app, and the rows are read back on another one; only the two emails, the
breached-password lookup and the IP limits are off.

Needs Postgres: set ``MBK_TEST_POSTGRES_URL`` to an asyncpg URL of a database migrated
with ``alembic upgrade head``. Skipped otherwise. Rows are committed, so they are deleted
again.
"""
import uuid
from collections.abc import AsyncGenerator
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from platform_shared.core.auth_events import AuthEventType
from platform_shared.db.models.auth_event import AuthEvent
from platform_shared.services.email_send_error import EmailSendError
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core import rate_limit
from app.core.config import settings
from app.db.session import AsyncSessionLocal
from app.main import app
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrganizationMember
from app.models.user.user import User
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

_PASSWORD = "correct-password"
_NEW_PASSWORD = "a-brand-new-password"
_SEND_VERIFICATION = "app.core.auth.send_verification_email"
_SEND_RESET = "app.core.auth.send_password_reset_email"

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
async def email(sessions: async_sessionmaker[AsyncSession]) -> AsyncGenerator[str, None]:
    """A new address. Whoever registered it is deleted afterwards, with what was made for them."""
    address = f"hook-writes-{uuid.uuid4().hex}@example.com"
    yield address
    async with sessions.begin() as db:
        user_id = await db.scalar(select(User.id).where(User.email == address))
        if user_id is None:
            return
        await db.execute(delete(AuthEvent).where(AuthEvent.user_id == user_id))
        await db.execute(delete(Organization).where(Organization.created_by == user_id))
        await db.execute(delete(User).where(User.id == user_id))


@pytest_asyncio.fixture()
async def client() -> AsyncGenerator[AsyncClient, None]:
    async def _unlimited() -> None:
        return None

    for limit in (
        rate_limit.check_register_rate_limit,
        rate_limit.check_email_verify_rate_limit,
        rate_limit.check_password_reset_rate_limit,
        rate_limit.check_totp_rate_limit,
        rate_limit.check_totp_account_not_locked,
    ):
        app.dependency_overrides[limit] = _unlimited
    with patch.object(settings, "hibp_enabled", False):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
            yield ac
    app.dependency_overrides.clear()


async def _register(client: AsyncClient, email: str) -> str:
    """Sign up and return the verification token the email would have carried."""
    with patch(_SEND_VERIFICATION, new=AsyncMock()) as send:
        response = await client.post("/auth/register", json={"email": email, "password": _PASSWORD})
    assert response.status_code == 201, response.text
    return send.await_args.args[1]


async def _event_types(sessions: async_sessionmaker[AsyncSession], email: str) -> list[str]:
    async with sessions() as db:
        rows = await db.execute(
            select(AuthEvent.event_type).join(User, User.id == AuthEvent.user_id).where(User.email == email)
        )
        return list(rows.scalars())


async def _workspaces(sessions: async_sessionmaker[AsyncSession], email: str) -> list[str]:
    async with sessions() as db:
        rows = await db.execute(
            select(Organization.name)
            .join(OrganizationMember, OrganizationMember.organization_id == Organization.id)
            .join(User, User.id == OrganizationMember.user_id)
            .where(User.email == email)
        )
        return list(rows.scalars())


@pytest.mark.asyncio
async def test_sign_up_saves_its_events_and_makes_no_workspace(
    client: AsyncClient, sessions: async_sessionmaker[AsyncSession], email: str,
) -> None:
    await _register(client, email)

    assert sorted(await _event_types(sessions, email)) == sorted(
        [AuthEventType.REGISTER_SUCCESS, AuthEventType.EMAIL_VERIFY_RESEND]
    )
    assert await _workspaces(sessions, email) == []


@pytest.mark.asyncio
async def test_a_sign_up_whose_email_fails_still_has_its_event(
    client: AsyncClient, sessions: async_sessionmaker[AsyncSession], email: str,
) -> None:
    failing = AsyncMock(side_effect=EmailSendError("boom", kind="transient"))
    with patch(_SEND_VERIFICATION, new=failing), pytest.raises(EmailSendError):
        await client.post("/auth/register", json={"email": email, "password": _PASSWORD})

    assert await _event_types(sessions, email) == [AuthEventType.REGISTER_SUCCESS]


@pytest.mark.asyncio
async def test_resend_verify_and_reset_save_their_events(
    client: AsyncClient, sessions: async_sessionmaker[AsyncSession], email: str,
) -> None:
    token = await _register(client, email)

    with patch(_SEND_VERIFICATION, new=AsyncMock()):
        resent = await client.post("/auth/request-verify-token", json={"email": email})
    assert resent.status_code == 202, resent.text
    assert (await _event_types(sessions, email)).count(AuthEventType.EMAIL_VERIFY_RESEND) == 2

    verified = await client.post("/auth/verify", json={"token": token})
    assert verified.status_code == 200, verified.text
    assert AuthEventType.EMAIL_VERIFY_SUCCESS in await _event_types(sessions, email)

    reset_tokens: list[str] = []

    async def _capture(_manager: object, _user: User, reset_token: str, _request: object = None) -> None:
        reset_tokens.append(reset_token)

    with patch("app.core.auth.UserManager.on_after_forgot_password", new=_capture):
        forgot = await client.post("/auth/forgot-password", json={"email": email})
    assert forgot.status_code == 202, forgot.text
    reset = await client.post("/auth/reset-password", json={"token": reset_tokens[0], "password": _NEW_PASSWORD})
    assert reset.status_code == 200, reset.text
    assert AuthEventType.PASSWORD_RESET_SUCCESS in await _event_types(sessions, email)


@pytest.mark.asyncio
async def test_a_data_export_saves_its_event(
    client: AsyncClient, sessions: async_sessionmaker[AsyncSession], email: str,
) -> None:
    token = await _register(client, email)
    assert (await client.post("/auth/verify", json={"token": token})).status_code == 200
    signed_in = await client.post("/auth/totp/login", json={"email": email, "password": _PASSWORD})
    assert signed_in.status_code == 200, signed_in.text

    headers = {"Authorization": f"Bearer {signed_in.json()['access_token']}"}
    # A new account has no workspace until its owner names one.
    created = await client.post("/organizations", headers=headers, json={"name": "Export Test"})
    assert created.status_code == 201, created.text
    workspace = created.json()

    exported = await client.get("/users/me/export", headers={**headers, "X-Organization-Id": workspace["id"]})

    assert exported.status_code == 200, exported.text
    assert AuthEventType.DATA_EXPORTED in await _event_types(sessions, email)
