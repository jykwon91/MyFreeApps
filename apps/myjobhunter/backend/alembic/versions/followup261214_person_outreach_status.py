"""Track outreach to a person: status and the next follow-up day

Revision ID: followup261214
Revises: people261213
Create Date: 2026-12-14

Downgrade: the previous schema has nowhere to keep these, so it first copies
every person with a status or a follow-up day to ``people_outreach_archive``
and the next upgrade restores from it.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "followup261214"
down_revision: str | None = "people261213"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_ARCHIVE = "people_outreach_archive"
_STATUSES = "'to_contact','requested','connected','messaged','replied','closed'"
_COLUMNS = "status, status_changed_at, next_follow_up_on"


def upgrade() -> None:
    op.add_column(
        "people", sa.Column("status", sa.String(20), nullable=False, server_default="to_contact"),
    )
    op.add_column("people", sa.Column("status_changed_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("people", sa.Column("next_follow_up_on", sa.Date(), nullable=True))
    if sa.inspect(op.get_bind()).has_table(_ARCHIVE):
        op.execute(
            f"UPDATE people p SET ({_COLUMNS}) = (a.status, a.status_changed_at, a.next_follow_up_on) "
            f"FROM {_ARCHIVE} a WHERE a.id = p.id"
        )
        op.drop_table(_ARCHIVE)
    op.create_check_constraint("chk_people_status", "people", f"status IN ({_STATUSES})")
    op.create_index(
        "ix_people_user_follow_up", "people", ["user_id", "next_follow_up_on"],
        postgresql_where=sa.text("next_follow_up_on IS NOT NULL"),
    )


def downgrade() -> None:
    op.execute(
        f"CREATE TABLE {_ARCHIVE} AS SELECT id, {_COLUMNS} FROM people "
        "WHERE status <> 'to_contact' OR status_changed_at IS NOT NULL OR next_follow_up_on IS NOT NULL"
    )
    # So a person or account deleted while rolled back takes the archived copy too.
    op.create_foreign_key(
        f"{_ARCHIVE}_id_fkey", _ARCHIVE, "people", ["id"], ["id"], ondelete="CASCADE",
    )
    op.drop_index("ix_people_user_follow_up", table_name="people")
    op.drop_constraint("chk_people_status", "people", type_="check")
    op.drop_column("people", "next_follow_up_on")
    op.drop_column("people", "status_changed_at")
    op.drop_column("people", "status")
