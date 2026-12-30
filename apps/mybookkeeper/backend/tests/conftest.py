import os
from collections.abc import AsyncGenerator, Iterator
from unittest.mock import MagicMock

import pytest

# Disable python-magic's libmagic DLL on Windows — it crashes the test
# interpreter with an access violation when the native libmagic DLL isn't
# installed.  The header-bytes fallback in report_processor.py covers the
# same allowlisted MIME types (PDF, JPEG, PNG) and is the path exercised by
# the report-processor unit tests.  Setting this at conftest import time
# ensures the guard fires before any test module is collected.
os.environ.setdefault("MAGIC_DISABLED", "1")

# Environment tag — set to "test" so init_sentry() does not require SENTRY_DSN.
# Must be set before settings is imported.
os.environ.setdefault("ENVIRONMENT", "test")

# Never report to the real Sentry from a test run. Settings read the app's
# ``.env``, which on a developer machine holds the real SENTRY_DSN, and any
# test that boots the lifespan would then send every WARNING+ log to the live
# project. Plain assignment (not setdefault) so neither the shell nor ``.env``
# can switch it back on. Must be set before settings is imported.
os.environ["SENTRY_DSN"] = ""

# Storage env vars — set before settings is imported so ``get_storage()``
# doesn't raise StorageNotConfiguredError when the lifespan or any
# service touches it. The ``_patch_storage_for_tests`` autouse fixture
# replaces the cached client with a MagicMock so no real network call
# is ever attempted.
os.environ.setdefault("MINIO_ENDPOINT", "test-minio:9000")
os.environ.setdefault("MINIO_ACCESS_KEY", "test-access-key")
os.environ.setdefault("MINIO_SECRET_KEY", "test-secret-key")
os.environ.setdefault("MINIO_BUCKET", "test-bucket")
os.environ.setdefault("MINIO_PUBLIC_ENDPOINT", "test-minio:9000")
import pytest_asyncio
from platform_shared.services import client_error_report_service
from platform_shared.testing.audit_erasure import audit_listener_attached
from platform_shared.testing.factories import install_fast_password_helper, make_user_fixture
from platform_shared.testing.sqlite_metadata import patch_metadata_for_sqlite
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, create_async_engine
from sqlalchemy.pool import StaticPool

# Swap argon2 for the fast test hasher before any app module is imported: a
# module that binds ``fastapi_users.password.PasswordHelper`` earlier keeps the
# real argon2 class, and its hashes can never be verified by login.
install_fast_password_helper()

import app.models  # noqa: F401 — registers every table before the patch below
import tests.postgres_metadata  # noqa: F401 — copies the models' metadata before the patch below
from app.core.audit import AUDIT_CONFIG
from app.db.base import Base
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrganizationMember
from app.models.user.user import User

pytest_plugins = ["tests.receipt_seed", "tests.reply_seed"]


@pytest.fixture(autouse=True)
def _skip_the_startup_error_prune(monkeypatch: pytest.MonkeyPatch) -> None:
    """Make the app's startup prune of expired error reports a no-op.

    The app's own engine here is an empty in-memory SQLite with no tables, and
    every ``TestClient(app)`` runs the startup. The prune is tested on real
    tables in packages/shared-backend (test_client_errors_router.py,
    test_client_errors_postgres.py).
    """

    async def _nothing_to_prune(**_kwargs: object) -> int:
        return 0

    monkeypatch.setattr(client_error_report_service, "prune_expired_client_errors", _nothing_to_prune)


@pytest.fixture(autouse=True)
def _patch_storage_for_tests(monkeypatch):
    """Replace the cached storage client with an in-memory MagicMock so
    every importer of ``get_storage`` sees a working storage without
    actually touching the network.

    Storage is now a hard requirement (the FastAPI lifespan refuses to
    boot on misconfig). Tests don't have a real MinIO, so we (a) ensure
    env vars are set above so the get_storage missing-vars check passes,
    then (b) inject a fake into ``_client`` so the function returns it
    without ever constructing a real Minio() client. Tests that want to
    assert misconfig behavior override by patching ``get_storage`` on
    the importing module directly.
    """
    fake = MagicMock()
    fake.bucket = "test-bucket"
    fake.generate_presigned_url.side_effect = (
        lambda key, ttl, **_kwargs: f"https://signed/{key}"
    )
    fake.ensure_bucket.return_value = None
    # ``generate_key`` is the storage key generator used by upload paths;
    # returning a MagicMock from it would fail downstream INSERTs that
    # bind the value as a string column.
    fake.generate_key.side_effect = lambda org_id, filename: f"{org_id}/test/{filename}"
    fake.upload_file.side_effect = lambda key, content, content_type: key

    from app.core import storage
    monkeypatch.setattr(storage, "_client", fake)


# Swap the PostgreSQL-only column types at conftest import time, which pytest
# does before it imports a single test module.
#
# SQLAlchemy memoizes a column's comparator on first use, and the comparator
# is what decides how an operator renders: a JSONB column turns
# ``Model.col.contains(...)`` into the PostgreSQL-only ``@>``, while a plain
# JSON column renders a portable LIKE. Reassigning ``column.type`` afterwards
# does NOT re-derive the memoized comparator. So if this patch ran later —
# from the session-scoped engine fixture, say — any expression built before
# the first database test kept ``@>`` and blew up on SQLite with
# ``unrecognized token: "@"``. Which test got there first depended on
# collection order and on how pytest-xdist happened to shard the run, so the
# breakage moved around whenever tests were added.
patch_metadata_for_sqlite(Base.metadata)

# After the patch: app.core.rate_limit reaches modules that build queries at import time.
from app.api import db_admin, plaid, public_inquiries, rent_reminders  # noqa: E402
from app.core import rate_limit  # noqa: E402


@pytest.fixture(autouse=True)
def _reset_signed_out_read_limits() -> Iterator[None]:
    """Clear the per-network limits on signed-out reads and account emails around every test.

    They are module-level, so without this requests from one test client add up
    across a worker's tests until an unrelated test is refused with 429.
    """
    limiters = (
        rate_limit.email_verify_limiter,
        rate_limit.invite_info_limiter,
        rate_limit.welcome_manual_gate_limiter,
        rate_limit.public_listing_limiter,
        rate_limit.calendar_feed_limiter,
        rate_limit.gmail_callback_limiter,
        rate_limit.health_limiter,
        rate_limit.password_reset_submit_limiter,
        # Charged as a dependency, so a 422 spends it too.
        public_inquiries.public_inquiry_limiter,
    )
    for limiter in limiters:
        limiter.reset()
    yield
    for limiter in limiters:
        limiter.reset()


@pytest.fixture(autouse=True)
def _reset_throttled_warnings() -> Iterator[None]:
    """Each test sees its own first WARNING: the throttles are module-level."""
    throttles = (db_admin.admin_key_log, plaid.rejected_webhook_log, rent_reminders.rejected_webhook_log)
    for throttle in throttles:
        throttle.reset()
    yield


@pytest_asyncio.fixture(scope="session")
async def _db_engine() -> AsyncGenerator[AsyncEngine, None]:
    """One in-memory database, built once for the whole run.

    The schema is 81 tables and 178 indexes. Creating it per test meant 259
    DDL statements before every one of ~3.5k tests, which was the bulk of a
    ten-minute suite. ``StaticPool`` keeps every connection pointed at the
    same in-memory database so the schema survives between tests; isolation
    comes from the per-test transaction in ``db`` below.
    """
    engine = create_async_engine(
        "sqlite+aiosqlite:///:memory:",
        poolclass=StaticPool,
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(engine.sync_engine, "connect")
    def _set_fk(dbapi_conn, _rec):  # type: ignore[no-untyped-def]
        dbapi_conn.execute("PRAGMA foreign_keys=OFF")

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    yield engine

    await engine.dispose()


@pytest_asyncio.fixture()
async def db(_db_engine: AsyncEngine) -> AsyncGenerator[AsyncSession, None]:
    """A session on the shared database, emptied when the test ends.

    Rows are deleted rather than rolled back: services under test commit
    through their own sessions, and wrapping those in a savepoint made a
    commit stop meaning what it means in production. Deleting afterwards
    keeps commit semantics identical to a real database while still
    skipping the schema rebuild — 81 DELETEs against mostly-empty tables
    against 259 DDL statements.
    """
    session = AsyncSession(bind=_db_engine, expire_on_commit=False)
    try:
        yield session
    finally:
        await session.close()
        async with _db_engine.begin() as conn:
            for table in reversed(Base.metadata.sorted_tables):
                await conn.execute(table.delete())


@pytest.fixture()
def audit_listeners():
    """Attach the audit listener (with MBK's AUDIT_CONFIG) for one test, then detach it.

    The listener lives on the global SQLAlchemy ``Session`` class, so leaving
    it attached makes every later test in the session write an audit row per
    changed field — the demo-seeding tests went from 664 to 15,230 statements
    purely from listener leakage. Any test that needs the listener must take
    this fixture rather than calling ``register_audit_listeners`` directly.
    """
    with audit_listener_attached(AUDIT_CONFIG):
        yield


test_user, test_org = make_user_fixture(
    user_model=User,
    org_model=Organization,
    org_member_model=OrganizationMember,
)
