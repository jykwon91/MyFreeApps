"""Test fixtures for MyJobHunter backend.

Isolation strategy:
- Each test function registers fresh users via the API.
- The ``db`` fixture empties every table after each test, so committed rows
  (route handlers, services and ``user_factory`` all commit) never reach the
  next test.
- Use `as_user(user)` fixture factory to get an httpx client bearing that
  user's JWT bearer token.
"""
import asyncio
import os
import sys
from pathlib import Path

# On Windows, asyncpg is incompatible with the default ProactorEventLoop
# policy when connections are reused across event loops (the situation that
# arises when ``totp_service.unit_of_work`` opens a new session inside a
# test). The SelectorEventLoop policy avoids this. Linux/macOS already use
# SelectorEventLoop by default — this is a Windows-only adjustment.
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
from collections.abc import AsyncGenerator, AsyncIterator, Callable
from contextlib import asynccontextmanager
from typing import Any

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool

from platform_shared.testing.factories import install_fast_password_helper, make_api_user_factory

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
from app.db.base import Base
from app.main import app

from tests.ci_shards import ALL_SHARDS, SHARD_ENV_VAR, shard_for


# ---------------------------------------------------------------------------
# CI sharding — see tests/ci_shards.py.
#
# With ``MJH_TEST_SHARD`` unset (a local run) every file is collected. With it
# set, only the files assigned to that shard are; every unlisted file belongs
# to the catch-all shard, so no test file can fall outside CI.
# ---------------------------------------------------------------------------

_TESTS_DIR = Path(__file__).parent


def pytest_configure(config: pytest.Config) -> None:
    shard = os.environ.get(SHARD_ENV_VAR)
    if shard is not None and shard not in ALL_SHARDS:
        raise pytest.UsageError(
            f"{SHARD_ENV_VAR}={shard!r} is not a shard in tests/ci_shards.py "
            f"(known: {', '.join(sorted(ALL_SHARDS))})",
        )


def pytest_ignore_collect(collection_path: Path, config: pytest.Config) -> bool | None:
    shard = os.environ.get(SHARD_ENV_VAR)
    if shard is None or not collection_path.is_relative_to(_TESTS_DIR):
        return None
    if not collection_path.name.startswith("test_") or collection_path.suffix != ".py":
        return None
    test_file = collection_path.relative_to(_TESTS_DIR).as_posix()
    return True if shard_for(test_file) != shard else None


# ---------------------------------------------------------------------------
# Default-disable HIBP + Turnstile for the whole test session.
#
# Tests that explicitly want HIBP enabled (test_hibp_validation.py) override
# this with ``monkeypatch.setattr(settings, "hibp_enabled", True)`` or by
# patching the module-level symbol directly. The same goes for Turnstile —
# test_turnstile.py monkeypatches ``settings.turnstile_secret_key`` per test.
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def _ai_features_open_to_everyone(monkeypatch: pytest.MonkeyPatch) -> None:
    """Production defaults to ``superusers``; tests of AI routes use ordinary users.

    ``tests/test_ai_features_mode.py`` sets the mode itself.
    """
    monkeypatch.setattr(settings, "ai_features_mode", "everyone")


@pytest.fixture(autouse=True)
def _no_superuser_ai_reserve(monkeypatch: pytest.MonkeyPatch) -> None:
    """Quota tests size the ceiling for the calls they make; ``test_ai_superuser_reserve.py`` sets the reserve."""
    monkeypatch.setattr(settings, "ai_superuser_reserved_daily_spend_usd", 0.0)


@pytest.fixture(autouse=True)
def _disable_external_auth_gates(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "hibp_enabled", False)
    monkeypatch.setattr(settings, "turnstile_secret_key", "")


# ---------------------------------------------------------------------------
# Default-disable the discovery embedding model for the whole test session.
#
# Loading the real fastembed all-MiniLM-L6-v2 model takes ~1s and ~250MB
# of RAM. The model is exercised by background tasks scheduled from
# /discover/sources/{id}/refresh, so an unmocked endpoint test would
# pull in the model on first hit and slow every subsequent shard.
#
# Tests that genuinely need to verify embedding behaviour
# (test_discovery_embedding_service.py) override this with their own
# autouse fixture that injects a deterministic fake.
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def _disable_discovery_embedding_background(monkeypatch: pytest.MonkeyPatch) -> None:
    """Replace the embedding background-task entry point with an async no-op.

    Also no-ops the synchronous profile-refresh path so service-layer
    tests of profile mutations don't spin up fastembed. The dedicated
    embedding-service tests override these by re-patching the module
    with a deterministic fake.
    """
    from app.services.discovery import discovery_embedding_service

    async def _noop_embed_pending(*args, **kwargs) -> None:
        return None

    async def _noop_refresh(*args, **kwargs) -> bool:
        return False

    monkeypatch.setattr(
        discovery_embedding_service,
        "embed_pending_for_user_background",
        _noop_embed_pending,
    )
    monkeypatch.setattr(
        discovery_embedding_service,
        "refresh_profile_embedding",
        _noop_refresh,
    )


# ---------------------------------------------------------------------------
# Default-disable inbox scoring for the whole test session.
#
# POST /discover/sources/{id}/refresh schedules ``score_user_inbox`` as a
# background task, and it calls Claude for every unscored posting. Unmocked,
# endpoint tests sent real requests to the Anthropic API with the placeholder
# key and failed on the 401 that came back.
#
# test_discovery_score_service.py exercises the real implementation and
# restores it with its own autouse fixture.
# ---------------------------------------------------------------------------


@pytest.fixture(autouse=True)
def _disable_discovery_scoring_background(monkeypatch: pytest.MonkeyPatch) -> None:
    """Replace the inbox-scoring background task with an async no-op."""
    from app.services.discovery import discovery_score_service

    async def _noop_score(*args: object, **kwargs: object) -> None:
        return None

    monkeypatch.setattr(discovery_score_service, "score_user_inbox", _noop_score)


# ---------------------------------------------------------------------------
# Service transactions see the test session's setup rows.
#
# Write services open their own ``unit_of_work``. Tests build fixtures through
# the ``db`` session and often only flush them, so a fresh session would not
# see those rows. When a test uses ``db``, each service ``unit_of_work`` first
# commits what ``db`` holds, then runs as a real, separate transaction (its own
# session, commit on exit, rollback on error), so returned rows are detached
# exactly as in production.
# ---------------------------------------------------------------------------


UNIT_OF_WORK_SERVICE_MODULES: tuple[str, ...] = (
    "app.services.application.application_service",
    "app.services.application.application_transition_service",
    "app.services.company.company_research_service",
    "app.services.company.company_service",
    "app.services.discovery.discovery_fetch_reaper",
    "app.services.discovery.discovery_fetch_service",
    "app.services.discovery.discovery_inbox_service",
    "app.services.discovery.discovery_promote_service",
    "app.services.discovery.discovery_source_service",
    "app.services.documents.document_service",
    "app.services.job_analysis.job_analysis_promote_service",
    "app.services.job_analysis.job_analysis_service",
    "app.services.people.application_contact_service",
    "app.services.people.connection_tracking_service",
    "app.services.people.linkedin_connection_service",
    "app.services.people.outreach_draft_service",
    "app.services.people.person_service",
    "app.services.jobs.resume_upload_service",
    "app.services.profile.profile_service",
)


@pytest.fixture(autouse=True)
def _service_unit_of_work_sees_test_rows(
    request: pytest.FixtureRequest, monkeypatch: pytest.MonkeyPatch,
) -> None:
    if "db" not in request.fixturenames:
        return
    test_db: AsyncSession = request.getfixturevalue("db")
    from app.db.session import unit_of_work as real_unit_of_work

    @asynccontextmanager
    async def _unit_of_work() -> AsyncIterator[AsyncSession]:
        if test_db.in_transaction():
            await test_db.commit()
        async with real_unit_of_work() as session:
            yield session

    for module in UNIT_OF_WORK_SERVICE_MODULES:
        monkeypatch.setattr(f"{module}.unit_of_work", _unit_of_work)


# ---------------------------------------------------------------------------
# Reset module-level limiter state between tests (PR C3)
# ---------------------------------------------------------------------------

@pytest.fixture(autouse=True)
def _reset_login_limiter():
    """Reset the per-IP login limiter buckets before every test.

    The ``app.core.rate_limit.login_limiter`` instance holds bucket state
    in a module-level dict; without this fixture the buckets accumulate
    across tests and a single test session exhausts the 10/5min budget,
    causing unrelated tests' login calls to receive 429.
    """
    from app.core.rate_limit import (
        email_verify_limiter,
        health_limiter,
        login_limiter,
        password_reset_limiter,
        password_reset_submit_limiter,
        register_limiter,
    )

    limiters = (login_limiter, register_limiter, password_reset_limiter, password_reset_submit_limiter, health_limiter, email_verify_limiter)
    for limiter in limiters:
        limiter.reset()
    yield
    for limiter in limiters:
        limiter.reset()


# ---------------------------------------------------------------------------
# Shared async engine (session-scoped, NullPool so no connection reuse)
# ---------------------------------------------------------------------------

@pytest_asyncio.fixture(scope="session")
async def db_engine():
    """Session-scoped async engine.

    Shared across all tests so connections created via ``unit_of_work`` (in
    services) bind to the same event loop pytest-asyncio uses for the whole
    run. See ``pytest.ini`` — both ``asyncio_default_fixture_loop_scope``
    and ``asyncio_default_test_loop_scope`` are set to ``session`` for the
    same reason.
    """
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    yield engine
    await engine.dispose()


# ---------------------------------------------------------------------------
# Per-test DB session (every table emptied after each test)
# ---------------------------------------------------------------------------

@pytest_asyncio.fixture(scope="function")
async def db(db_engine: AsyncEngine) -> AsyncGenerator[AsyncSession, None]:
    """A session on the test database, emptied when the test ends.

    Mirrors MyBookkeeper's ``db`` fixture. A rollback alone cannot isolate
    these tests: route handlers, ``user_factory`` and services that open
    their own ``unit_of_work`` all COMMIT, so rows outlived the test and
    leaked into later ones (an audit test read another test's audit rows).
    Closing the session discards anything still uncommitted; deleting from
    every table afterwards removes what was committed, so each test starts
    from an empty schema while commits keep their production meaning.
    """
    session_factory = async_sessionmaker(db_engine, expire_on_commit=False)
    session = session_factory()
    try:
        yield session
    finally:
        await session.close()
        async with db_engine.begin() as conn:
            for table in reversed(Base.metadata.sorted_tables):
                await conn.execute(table.delete())


# ---------------------------------------------------------------------------
# Unauthenticated httpx test client (wires the test DB session)
# ---------------------------------------------------------------------------

@pytest_asyncio.fixture(scope="function")
async def client(db: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    """Return an httpx async client pointed at the FastAPI app.

    Overrides get_db so all requests share the rolled-back test transaction.
    """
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


# ---------------------------------------------------------------------------
# User factory — creates users via /auth/register and hard-deletes on teardown.
# Shared implementation lives in platform_shared.testing.factories.
# ---------------------------------------------------------------------------

from app.db.session import get_db as _mjh_get_db  # noqa: E402

user_factory = make_api_user_factory(
    app=app,
    database_url_getter=lambda: settings.database_url,
    get_db_dep=_mjh_get_db,
)


# ---------------------------------------------------------------------------
# Authenticated client factory
# ---------------------------------------------------------------------------

@pytest_asyncio.fixture(scope="function")
async def as_user(db: AsyncSession) -> Callable:
    """Return a factory that yields an authenticated AsyncClient for a user.

    Usage in tests:
        user = await user_factory()
        async with (await as_user(user)) as authed:
            resp = await authed.get("/api/profile")
    """
    from app.db.session import get_db as _get_db

    async def _override_get_db():
        yield db

    async def _make_client(user: dict[str, Any]) -> AsyncClient:
        # First get the token via the API
        token_resp = await AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
        ).post(
            "/auth/jwt/login",
            data={"username": user["email"], "password": user["password"]},
        )
        assert token_resp.status_code == 200, f"Login failed: {token_resp.text}"
        token = token_resp.json()["access_token"]

        app.dependency_overrides[_get_db] = _override_get_db
        return AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://test",
            headers={"Authorization": f"Bearer {token}"},
        )

    return _make_client
