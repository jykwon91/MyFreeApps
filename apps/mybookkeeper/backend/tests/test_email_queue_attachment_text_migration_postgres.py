"""The ``attachtext261230`` migration's downgrade refuses to cut a long attachment id, on a database of its own.

The downgrade takes ``ACCESS EXCLUSIVE`` on ``email_queue`` (until the test rolls back), which would deadlock
with other xdist workers writing it on the shared ``MBK_TEST_POSTGRES_URL`` database, so this runs in a private
database migrated to head (``migrated_private_database``). Needs ``MBK_TEST_POSTGRES_URL`` and a role with
``CREATEDB``; skipped without the URL.
"""
import importlib.util
from collections.abc import Callable, Iterator
from pathlib import Path
from types import ModuleType

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import text
from sqlalchemy.engine import Connection

from app.models.integrations.sync_log import SyncLog
from app.repositories.email import email_queue_repo
from tests.private_postgres_database import migrated_private_database
from tests.test_email_queue_long_attachment_id_postgres import LONG_ATTACHMENT_ID
from tests.transaction_postgres_support import POSTGRES_URL, open_workspace, requires_postgres

pytestmark = requires_postgres

MIGRATION_FILE = (
    Path(__file__).resolve().parents[1] / "alembic" / "versions" / "attachtext261230_email_queue_attachment_id_text.py"
)


@pytest.fixture(scope="module")
def private_database_url() -> Iterator[str]:
    with migrated_private_database(POSTGRES_URL or "") as url:
        yield url


def _migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("attachtext261230", MIGRATION_FILE)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _run_in_migration_context(connection: Connection, step: Callable[[], None]) -> None:
    with Operations.context(MigrationContext.configure(connection)):
        step()


async def _column_type(connection: Connection) -> str:
    return (await connection.execute(text(
        "SELECT data_type FROM information_schema.columns WHERE table_name = 'email_queue' AND column_name = 'attachment_id'"
    ))).scalar_one()


@pytest.mark.asyncio
async def test_the_downgrade_names_the_rows_it_cannot_keep_and_leaves_the_column_alone(
    private_database_url: str,
) -> None:
    migration = _migration()
    async with open_workspace(private_database_url) as ws, ws.sessions() as db:
        sync_log = SyncLog(organization_id=ws.org_id, user_id=ws.user_id, provider="gmail", status="running")
        db.add(sync_log)
        await db.flush()
        await email_queue_repo.insert_ignore_conflict(
            db, organization_id=ws.org_id, user_id=ws.user_id, message_id="msg-1", sync_log_id=sync_log.id,
            attachment_id=LONG_ATTACHMENT_ID, attachment_filename=None, attachment_content_type=None,
            email_subject=None,
        )
        connection = await db.connection()
        with pytest.raises(RuntimeError, match=r"1 email_queue row\(s\) have an attachment_id longer than 255"):
            await connection.run_sync(_run_in_migration_context, migration.downgrade)
        await db.rollback()
        assert await _column_type(await db.connection()) == "text"


@pytest.mark.asyncio
async def test_the_downgrade_narrows_the_column_when_every_id_fits_and_the_upgrade_widens_it_again(
    private_database_url: str,
) -> None:
    migration = _migration()
    async with open_workspace(private_database_url) as ws, ws.sessions() as db:
        connection = await db.connection()
        await connection.run_sync(_run_in_migration_context, migration.downgrade)
        assert await _column_type(connection) == "character varying"
        await connection.run_sync(_run_in_migration_context, migration.upgrade)
        assert await _column_type(connection) == "text"
        await db.rollback()
