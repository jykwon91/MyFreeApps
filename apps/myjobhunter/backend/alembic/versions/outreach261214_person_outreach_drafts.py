"""Keep the drafted connection note and follow-up message on a person

Also lets ``extraction_logs`` record the ``outreach_draft`` Claude calls.

Revision ID: outreach261214
Revises: followup261214
Create Date: 2026-12-14

Downgrade: the previous schema has nowhere to keep drafts, so it first copies
them to ``people_draft_archive`` and the next upgrade restores from it. Usage
rows already logged as ``outreach_draft`` are kept as they are: the old check
is restored ``NOT VALID``, so it only applies to new rows.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "outreach261214"
down_revision: str | None = "followup261214"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_ARCHIVE = "people_draft_archive"
_COLUMNS = "connection_note, follow_up_message"
_CHECK = "chk_extraction_log_context_type"
_OLD_CONTEXTS = (
    "'resume_parse','jd_parse','company_research','cover_letter','resume_tailor',"
    "'email_classify','job_analysis','other','resume_critique','resume_rewrite','jd_url_parse'"
)


def upgrade() -> None:
    op.add_column("people", sa.Column("connection_note", sa.Text(), nullable=True))
    op.add_column("people", sa.Column("follow_up_message", sa.Text(), nullable=True))
    if sa.inspect(op.get_bind()).has_table(_ARCHIVE):
        op.execute(
            f"UPDATE people p SET ({_COLUMNS}) = (a.connection_note, a.follow_up_message) "
            f"FROM {_ARCHIVE} a WHERE a.id = p.id"
        )
        op.drop_table(_ARCHIVE)
    op.drop_constraint(_CHECK, "extraction_logs", type_="check")
    op.create_check_constraint(
        _CHECK, "extraction_logs", f"context_type IN ({_OLD_CONTEXTS},'outreach_draft')",
    )


def downgrade() -> None:
    op.drop_constraint(_CHECK, "extraction_logs", type_="check")
    op.create_check_constraint(
        _CHECK, "extraction_logs", f"context_type IN ({_OLD_CONTEXTS})", postgresql_not_valid=True,
    )
    op.execute(
        f"CREATE TABLE {_ARCHIVE} AS SELECT id, {_COLUMNS} FROM people "
        "WHERE connection_note IS NOT NULL OR follow_up_message IS NOT NULL"
    )
    # So a person or account deleted while rolled back takes the archived copy too.
    op.create_foreign_key(
        f"{_ARCHIVE}_id_fkey", _ARCHIVE, "people", ["id"], ["id"], ondelete="CASCADE",
    )
    op.drop_column("people", "follow_up_message")
    op.drop_column("people", "connection_note")
