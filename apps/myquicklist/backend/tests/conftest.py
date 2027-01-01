"""Test fixtures for MyQuickList backend.

Single-user app — no registration endpoint. Tests create the seed user
directly via the DB, then log in via /auth/jwt/login.

Mirrors apps/myjobhunter/backend/tests/conftest.py for all shared patterns.
"""
import asyncio
import os
import sys

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

from collections.abc import AsyncGenerator

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from platform_shared.testing.factories import install_fast_password_helper

# Swap argon2 for the fast test hasher before any app module is imported: a
# module that binds ``fastapi_users.password.PasswordHelper`` earlier keeps the
# real argon2 class, and its hashes can never be verified by login.
install_fast_password_helper()

# Never report to the real Sentry from a test run. Settings read the app's
# ``.env``, which on a developer machine holds the real SENTRY_DSN, and any
# test that boots the lifespan would then send every WARNING+ log to the live
# project. Plain assignment (not setdefault) so neither the shell nor ``.env``
# can switch it back on. Must be set before settings is imported.
os.environ["SENTRY_DSN"] = ""

from app.core.config import settings
from app.main import app


@pytest.fixture(autouse=True)
def _disable_external_auth_gates(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "hibp_enabled", False)
    monkeypatch.setattr(settings, "turnstile_secret_key", "")


@pytest.fixture(autouse=True)
def _reset_login_limiter():
    """Reset the per-network sign-in and account-email limits around every test."""
    from app.core.rate_limit import (
        capture_limiter,
        email_verify_limiter,
        entry_write_limiter,
        health_limiter,
        list_write_limiter,
        login_limiter,
        manual_categorize_limiter,
        password_reset_limiter,
        password_reset_submit_limiter,
        read_limiter,
        text_edit_limiter,
    )

    limiters = (
        login_limiter,
        password_reset_limiter,
        password_reset_submit_limiter,
        health_limiter,
        email_verify_limiter,
        capture_limiter,
        manual_categorize_limiter,
        list_write_limiter,
        entry_write_limiter,
        read_limiter,
        text_edit_limiter,
    )
    for limiter in limiters:
        limiter.reset()
    yield
    for limiter in limiters:
        limiter.reset()


@pytest_asyncio.fixture(scope="session")
async def db_engine():
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    yield engine
    await engine.dispose()


@pytest_asyncio.fixture(scope="function")
async def db(db_engine) -> AsyncGenerator[AsyncSession, None]:
    session_factory = async_sessionmaker(db_engine, expire_on_commit=False)
    async with session_factory() as session:
        await session.begin()
        yield session
        await session.rollback()


@pytest_asyncio.fixture(scope="function")
async def client(db: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    from app.db.session import get_db as _get_db

    async def _override_get_db():
        yield db

    app.dependency_overrides[_get_db] = _override_get_db

    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
    ) as ac:
        yield ac

    app.dependency_overrides.clear()
