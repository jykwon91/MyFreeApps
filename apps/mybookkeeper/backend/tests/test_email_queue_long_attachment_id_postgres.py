"""A Gmail attachment id longer than 255 characters queues and reads back, on the real database.

Gmail stores ``body.attachmentId`` verbatim with no length limit. ``email_queue.attachment_id`` was VARCHAR(255),
so a longer id raised ``StringDataRightTruncation`` on insert and aborted the organization's whole discovery run.
SQLite doesn't enforce VARCHAR length, so this needs Postgres: set ``MBK_TEST_POSTGRES_URL`` to an asyncpg URL
of a database migrated with ``alembic upgrade head``. Skipped otherwise. Nothing here changes the schema; the
rows are removed with the workspace.
"""
import uuid

import pytest
from sqlalchemy import select

from app.models.email.email_queue import EmailQueue
from app.models.integrations.sync_log import SyncLog
from app.repositories.email import email_queue_repo
from tests.long_attachment_id import LONG_ATTACHMENT_ID
from tests.transaction_postgres_support import POSTGRES_URL, open_workspace, requires_postgres

pytestmark = requires_postgres


@pytest.mark.asyncio
async def test_an_attachment_id_over_255_characters_is_stored_once_and_read_back() -> None:
    async with open_workspace(POSTGRES_URL or "") as ws:
        async with ws.sessions() as db, db.begin():
            sync_log = SyncLog(organization_id=ws.org_id, user_id=ws.user_id, provider="gmail", status="running")
            db.add(sync_log)
            await db.flush()
            message_id = f"msg-{uuid.uuid4().hex}"
            for _ in range(2):
                await email_queue_repo.insert_ignore_conflict(
                    db, organization_id=ws.org_id, user_id=ws.user_id, message_id=message_id,
                    sync_log_id=sync_log.id, attachment_id=LONG_ATTACHMENT_ID,
                    attachment_filename="invoice.pdf", attachment_content_type="application/pdf",
                    email_subject="Invoice",
                )
        async with ws.sessions() as db:
            stored = (await db.execute(select(EmailQueue.attachment_id).where(EmailQueue.message_id == message_id))).scalars().all()
        assert stored == [LONG_ATTACHMENT_ID]
