"""Personal transactions never carry a property, on the real database.

The migration's ``chk_txn_personal_no_property`` refuses one, and the admin
"reassign property" bulk update (raw SQL with ``ILIKE``, which SQLite can't
run) leaves personal rows out instead of failing on the constraint, and split rows
out instead of giving them a property beside their shares.

Needs Postgres: set ``MBK_TEST_POSTGRES_URL`` to an asyncpg URL of a database
migrated with ``alembic upgrade head``. Skipped otherwise. Rows are committed,
so everything is deleted again at the end.
"""
import os
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

import pytest
import pytest_asyncio
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.models.documents.document import Document
from app.models.extraction.extraction import Extraction
from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.models.user.user import User
from app.repositories import db_admin_repo
from platform_shared.testing.audit_erasure import TEST_ACCOUNT_PASSWORD_HASH

POSTGRES_URL = os.environ.get("MBK_TEST_POSTGRES_URL")

pytestmark = pytest.mark.skipif(not POSTGRES_URL, reason="MBK_TEST_POSTGRES_URL isn't set")


@dataclass(frozen=True)
class Workspace:
    sessions: async_sessionmaker[AsyncSession]
    org_id: uuid.UUID
    user_id: uuid.UUID
    old_house: uuid.UUID
    new_house: uuid.UUID
    extraction_id: uuid.UUID


def _txn(ws: Workspace, *, scope: str, property_id: uuid.UUID | None) -> Transaction:
    return Transaction(
        id=uuid.uuid4(), organization_id=ws.org_id, user_id=ws.user_id, extraction_id=ws.extraction_id,
        property_id=property_id, transaction_scope=scope, vendor="CenterPoint Energy",
        transaction_date=date(2026, 8, 1), tax_year=2026, amount=Decimal("120.50"),
        transaction_type="expense", category="utilities", status="approved", tax_relevant=False,
    )


@pytest_asyncio.fixture()
async def workspace() -> AsyncIterator[Workspace]:
    engine = create_async_engine(POSTGRES_URL or "")
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    old_house, new_house = uuid.uuid4(), uuid.uuid4()
    document_id, extraction_id = uuid.uuid4(), uuid.uuid4()
    try:
        async with sessions() as db, db.begin():
            db.add(User(
                id=user_id, email=f"pnp-{uuid.uuid4().hex[:8]}@example.com",
                hashed_password=TEST_ACCOUNT_PASSWORD_HASH, is_active=True, is_superuser=False,
                is_verified=True, totp_enabled=False,
            ))
            await db.flush()
            db.add(Organization(id=org_id, name="Personal no property check", created_by=user_id))
            await db.flush()
            db.add_all([
                Property(id=old_house, organization_id=org_id, user_id=user_id, name="6732 Peerless"),
                Property(id=new_house, organization_id=org_id, user_id=user_id, name="6734 Peerless"),
                Document(id=document_id, organization_id=org_id, user_id=user_id, file_name="centerpoint-aug.pdf"),
            ])
            await db.flush()
            db.add(Extraction(id=extraction_id, document_id=document_id, organization_id=org_id, user_id=user_id))
        yield Workspace(sessions, org_id, user_id, old_house, new_house, extraction_id)
    finally:
        async with sessions() as db, db.begin():
            # Properties, documents, extractions and transactions cascade from the organization.
            await db.execute(delete(Organization).where(Organization.id == org_id))
            await db.execute(delete(User).where(User.id == user_id))
        await engine.dispose()


@pytest.mark.asyncio
async def test_the_database_refuses_a_personal_row_with_a_property(workspace: Workspace) -> None:
    async with workspace.sessions() as db:
        db.add(_txn(workspace, scope="personal", property_id=workspace.old_house))
        with pytest.raises(IntegrityError, match="chk_txn_personal_no_property"):
            await db.commit()


@pytest.mark.asyncio
async def test_admin_reassign_moves_rental_rows_and_leaves_personal_ones(workspace: Workspace) -> None:
    rental = _txn(workspace, scope="rental", property_id=workspace.old_house)
    personal = _txn(workspace, scope="personal", property_id=None)
    async with workspace.sessions() as db, db.begin():
        db.add_all([rental, personal])

    async with workspace.sessions() as db, db.begin():
        updated = await db_admin_repo.bulk_update_property(
            db, str(workspace.org_id), "centerpoint", "centerpoint-aug", str(workspace.new_house),
        )

    assert updated == 1
    async with workspace.sessions() as db:
        rows = dict((await db.execute(
            select(Transaction.id, Transaction.property_id).where(Transaction.id.in_([rental.id, personal.id]))
        )).all())
    assert rows == {rental.id: workspace.new_house, personal.id: None}


@pytest.mark.asyncio
async def test_admin_reassign_leaves_split_rows_alone(workspace: Workspace) -> None:
    single = _txn(workspace, scope="rental", property_id=workspace.old_house)
    split = _txn(workspace, scope="rental", property_id=None)
    split.property_splits = [
        TransactionPropertySplit(property_id=workspace.old_house, amount=Decimal("60.25")),
        TransactionPropertySplit(property_id=workspace.new_house, amount=Decimal("60.25")),
    ]
    async with workspace.sessions() as db, db.begin():
        db.add_all([single, split])

    async with workspace.sessions() as db, db.begin():
        updated = await db_admin_repo.bulk_update_property(
            db, str(workspace.org_id), "centerpoint", "centerpoint-aug", str(workspace.new_house),
        )

    assert updated == 1
    async with workspace.sessions() as db:
        rows = dict((await db.execute(
            select(Transaction.id, Transaction.property_id).where(Transaction.id.in_([single.id, split.id]))
        )).all())
        shares = (await db.execute(
            select(TransactionPropertySplit.transaction_id).where(TransactionPropertySplit.transaction_id == split.id)
        )).all()
    assert rows == {single.id: workspace.new_house, split.id: None}
    assert len(shares) == 2
