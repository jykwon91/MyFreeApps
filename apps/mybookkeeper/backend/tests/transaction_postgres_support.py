"""A committed workspace on the real database, for the Postgres-only transaction tests.

SQLite has neither ``ILIKE`` nor constraint triggers, so tests of the raw-SQL
admin update and of the split-consistency triggers run against a Postgres
migrated with ``alembic upgrade head`` (``MBK_TEST_POSTGRES_URL``, an asyncpg
URL). Rows are committed, so ``open_workspace`` deletes them again on exit.
"""
import os
import uuid
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.models.documents.document import Document
from app.models.extraction.extraction import Extraction
from app.models.organization.organization import Organization
from app.models.properties.property import Property
from app.models.transactions.transaction import Transaction
from app.models.transactions.transaction_property_split import TransactionPropertySplit
from app.models.user.user import User
from platform_shared.testing.audit_erasure import TEST_ACCOUNT_PASSWORD_HASH

POSTGRES_URL = os.environ.get("MBK_TEST_POSTGRES_URL")

requires_postgres = pytest.mark.skipif(not POSTGRES_URL, reason="MBK_TEST_POSTGRES_URL isn't set")


@dataclass(frozen=True)
class Workspace:
    sessions: async_sessionmaker[AsyncSession]
    org_id: uuid.UUID
    user_id: uuid.UUID
    old_house: uuid.UUID
    new_house: uuid.UUID
    extraction_id: uuid.UUID


def a_transaction(
    ws: Workspace,
    *,
    scope: str = "rental",
    property_id: uuid.UUID | None = None,
    amount: Decimal = Decimal("120.50"),
    transaction_type: str = "expense",
    category: str = "utilities",
) -> Transaction:
    return Transaction(
        id=uuid.uuid4(), organization_id=ws.org_id, user_id=ws.user_id, extraction_id=ws.extraction_id,
        property_id=property_id, transaction_scope=scope, vendor="CenterPoint Energy",
        transaction_date=date(2026, 8, 1), tax_year=2026, amount=amount,
        transaction_type=transaction_type, category=category, status="approved", tax_relevant=False,
    )


def an_even_split(ws: Workspace, amount: Decimal = Decimal("120.50")) -> list[TransactionPropertySplit]:
    half = amount / 2
    return [
        TransactionPropertySplit(property_id=ws.old_house, amount=half),
        TransactionPropertySplit(property_id=ws.new_house, amount=half),
    ]


@asynccontextmanager
async def open_workspace(url: str) -> AsyncIterator[Workspace]:
    engine = create_async_engine(url)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    user_id, org_id = uuid.uuid4(), uuid.uuid4()
    old_house, new_house = uuid.uuid4(), uuid.uuid4()
    document_id, extraction_id = uuid.uuid4(), uuid.uuid4()
    try:
        async with sessions() as db, db.begin():
            db.add(User(
                id=user_id, email=f"pg-{uuid.uuid4().hex[:8]}@example.com",
                hashed_password=TEST_ACCOUNT_PASSWORD_HASH, is_active=True, is_superuser=False,
                is_verified=True, totp_enabled=False,
            ))
            await db.flush()
            db.add(Organization(id=org_id, name="Postgres transaction check", created_by=user_id))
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
