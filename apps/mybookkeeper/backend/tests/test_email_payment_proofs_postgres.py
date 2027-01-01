"""``email_payment_proofs`` on migrated Postgres: what SQLite here can't show.

The shared SQLite database runs with foreign keys off and builds its schema from
the model, so the cascades, the migration and the savepoint around a refused
proof are checked here, in a private database (the downgrade is DDL). Needs
``MBK_TEST_POSTGRES_URL`` and a role with ``CREATEDB``; skipped without the URL.
"""
import importlib.util
import uuid
from collections.abc import AsyncIterator, Callable, Iterator
from pathlib import Path
from types import ModuleType
from unittest.mock import patch

import pytest
import pytest_asyncio
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from alembic.operations import Operations
from platform_shared.testing.audit_erasure import (
    TEST_ACCOUNT_PASSWORD_HASH,
    delete_account_through_route,
)
from sqlalchemy import func, select, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.core.auth import current_active_user
from app.db.session import get_db
from app.main import app
from app.models.documents.document import Document
from app.models.email.email_payment_proof import EmailPaymentProof
from app.models.organization.organization import Organization
from app.models.organization.organization_member import OrganizationMember
from app.models.transactions.transaction import Transaction
from app.models.user.user import User
from app.repositories import email_payment_proof_repo
from tests.email_payment_proof_seed import read_email, utility_bill, zelle_payment
from tests.postgres_metadata import MODEL_METADATA
from tests.private_postgres_database import migrated_private_database
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

pytestmark = requires_postgres

MIGRATION_FILE = (
    Path(__file__).resolve().parents[1] / "alembic" / "versions" / "emailproof261230_add_email_payment_proofs.py"
)
TABLE = "email_payment_proofs"


@pytest.fixture(scope="module")
def private_database_url() -> Iterator[str]:
    with migrated_private_database(POSTGRES_URL or "") as url:
        yield url


@pytest_asyncio.fixture()
async def pg(private_database_url: str) -> AsyncIterator[AsyncSession]:
    """A session on the private database whose every write is rolled back at the end."""
    engine = create_async_engine(private_database_url)
    try:
        async with engine.connect() as connection:
            outer = await connection.begin()
            session = AsyncSession(
                bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False,
            )
            try:
                yield session
            finally:
                await session.close()
                await outer.rollback()
    finally:
        await engine.dispose()


async def _workspace(pg: AsyncSession) -> tuple[User, uuid.UUID]:
    user = User(
        id=uuid.uuid4(), email=f"proof-{uuid.uuid4().hex[:8]}@example.com",
        hashed_password=TEST_ACCOUNT_PASSWORD_HASH, is_active=True, is_superuser=False,
        is_verified=True, totp_enabled=False,
    )
    pg.add(user)
    await pg.flush()
    org = Organization(id=uuid.uuid4(), name="Proof Org", created_by=user.id)
    pg.add(org)
    await pg.flush()
    pg.add(OrganizationMember(organization_id=org.id, user_id=user.id, org_role="owner"))
    await pg.commit()
    return user, org.id


async def _count(pg: AsyncSession, model: type) -> int:
    return await pg.scalar(select(func.count()).select_from(model)) or 0


@pytest.mark.asyncio
async def test_deleting_the_account_removes_its_proofs(pg: AsyncSession) -> None:
    user, org_id = await _workspace(pg)
    await read_email(pg, org_id, user.id, zelle_payment(), message_id="booked")
    # A duplicate of a row with no proof: a proof with no document to cascade from.
    await read_email(pg, org_id, user.id, zelle_payment(date="2031-04-10"), message_id="duplicate")
    assert await _count(pg, EmailPaymentProof) == 2

    status = await delete_account_through_route(
        app=app, db=pg, user=user, current_active_user=current_active_user, get_db=get_db,
        unit_of_work_path="app.api.account.unit_of_work",
    )

    assert status == 204
    assert await _count(pg, EmailPaymentProof) == 0


@pytest.mark.asyncio
async def test_a_proof_goes_with_its_document(pg: AsyncSession) -> None:
    user, org_id = await _workspace(pg)
    await read_email(pg, org_id, user.id, utility_bill())

    await pg.execute(text("DELETE FROM documents WHERE organization_id = :org"), {"org": org_id})

    assert await _count(pg, EmailPaymentProof) == 0


@pytest.mark.asyncio
async def test_a_refused_proof_leaves_the_booking_committed(pg: AsyncSession) -> None:
    user, org_id = await _workspace(pg)
    real_create = email_payment_proof_repo.create

    async def _refused(session: AsyncSession, proof: EmailPaymentProof) -> EmailPaymentProof:
        proof.direction = "sideways"
        return await real_create(session, proof)

    with patch.object(email_payment_proof_repo, "create", _refused):
        await read_email(pg, org_id, user.id, utility_bill())

    assert (await _count(pg, Transaction), await _count(pg, Document)) == (1, 1)
    assert await _count(pg, EmailPaymentProof) == 0


@pytest.mark.asyncio
async def test_a_proof_outlives_the_row_it_duplicated(pg: AsyncSession) -> None:
    user, org_id = await _workspace(pg)
    await read_email(pg, org_id, user.id, zelle_payment())
    await read_email(pg, org_id, user.id, zelle_payment(date="2031-04-10"))
    duplicate = EmailPaymentProof.document_id.is_(None)
    assert await pg.scalar(select(EmailPaymentProof.duplicate_of_transaction_id).where(duplicate))

    await pg.execute(text("DELETE FROM transactions WHERE organization_id = :org"), {"org": org_id})

    assert await pg.scalar(select(func.count()).select_from(EmailPaymentProof).where(
        duplicate, EmailPaymentProof.duplicate_of_transaction_id.is_(None),
    )) == 1


def _migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("emailproof261230", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _differences(connection: Connection) -> list:
    """What autogenerate would change about the proofs table: migration against model."""
    context = MigrationContext.configure(connection, opts={
        "include_object": lambda obj, name, type_, reflected, other: (
            type_ != "table" or name == TABLE
        ),
    })
    return compare_metadata(context, MODEL_METADATA)


def _run(connection: Connection, step: Callable[[], None]) -> None:
    with Operations.context(MigrationContext.configure(connection)):
        step()


def _exists(connection: Connection) -> bool:
    return connection.execute(text(f"SELECT to_regclass('{TABLE}') IS NOT NULL")).scalar_one()


@pytest.mark.asyncio
async def test_migration_downgrades_and_upgrades_to_the_model(private_database_url: str) -> None:
    migration = _migration()
    engine = create_async_engine(private_database_url)
    try:
        async with engine.connect() as connection:
            outer = await connection.begin()
            await connection.run_sync(_run, migration.downgrade)
            assert not await connection.run_sync(_exists)
            await connection.run_sync(_run, migration.upgrade)
            assert await connection.run_sync(_exists)
            assert await connection.run_sync(_differences) == []
            await outer.rollback()
    finally:
        await engine.dispose()
