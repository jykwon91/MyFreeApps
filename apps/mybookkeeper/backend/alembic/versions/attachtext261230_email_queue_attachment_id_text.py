"""Widen email_queue.attachment_id from VARCHAR(255) to TEXT.

Gmail's ``body.attachmentId`` is stored verbatim and has no documented length limit. The
model declared ``String(500)`` but ``f3a4b5c6d7e8`` created the column as VARCHAR(255), so an
id over 255 characters made the insert raise ``StringDataRightTruncation`` and aborted that
organization's whole discovery run. TEXT has no limit to outgrow, so the model and the
database now agree on that.

VARCHAR(n) to TEXT is a metadata-only change in Postgres: no table rewrite and no index
rebuild (measured on Postgres 18: the table's and the unique index's ``relfilenode`` are the
same before and after). It still takes ACCESS EXCLUSIVE on ``email_queue`` for an instant,
so ``SET LOCAL lock_timeout = '5s'`` makes the deploy fail fast instead of queueing every
email read behind a long open transaction.

The downgrade narrows the column again and so refuses, with the count, when a value over
255 characters exists: those rows can't be kept in the old column, and the migration never
truncates or deletes data.

Revision ID: attachtext261230
Revises: rentremuserix261227
Create Date: 2026-12-30 00:00:00.000000
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "attachtext261230"
down_revision: str | None = "rentremuserix261227"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD_LENGTH = 255


def upgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.alter_column(
        "email_queue", "attachment_id",
        existing_type=sa.String(OLD_LENGTH), type_=sa.Text(),
        existing_nullable=False, existing_server_default="legacy",
    )


def downgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    too_long = op.get_bind().execute(
        sa.text("SELECT count(*) FROM email_queue WHERE length(attachment_id) > :limit"),
        {"limit": OLD_LENGTH},
    ).scalar_one()
    if too_long:
        raise RuntimeError(
            f"{too_long} email_queue row(s) have an attachment_id longer than {OLD_LENGTH} characters, "
            f"which VARCHAR({OLD_LENGTH}) can't hold. Delete or shorten them deliberately, then downgrade again."
        )
    op.alter_column(
        "email_queue", "attachment_id",
        existing_type=sa.Text(), type_=sa.String(OLD_LENGTH),
        existing_nullable=False, existing_server_default="legacy",
    )
