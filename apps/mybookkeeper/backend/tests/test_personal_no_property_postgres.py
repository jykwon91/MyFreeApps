"""Personal transactions never carry a property, on the real database.

The migration's ``chk_txn_personal_no_property`` refuses one.

Needs Postgres: set ``MBK_TEST_POSTGRES_URL`` to an asyncpg URL of a database
migrated with ``alembic upgrade head``. Skipped otherwise. Rows are committed,
so everything is deleted again at the end.
"""
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio
from sqlalchemy.exc import IntegrityError

from tests.transaction_postgres_support import (
    POSTGRES_URL,
    Workspace,
    a_transaction,
    open_workspace,
    requires_postgres,
)

pytestmark = requires_postgres


@pytest_asyncio.fixture()
async def workspace() -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        yield ws


@pytest.mark.asyncio
async def test_the_database_refuses_a_personal_row_with_a_property(workspace: Workspace) -> None:
    async with workspace.sessions() as db:
        db.add(a_transaction(workspace, scope="personal", property_id=workspace.old_house))
        with pytest.raises(IntegrityError, match="chk_txn_personal_no_property"):
            await db.commit()
