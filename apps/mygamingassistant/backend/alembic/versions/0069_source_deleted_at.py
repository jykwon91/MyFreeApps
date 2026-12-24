"""Move source soft-delete from config_json['deleted'] to a deleted_at column

Revision ID: 0069
Revises: 0068
Create Date: 2026-12-24

A source used to be soft-deleted by writing ``"deleted": true`` into its
``config_json``, and every reader re-checked the key in Python. It is now a
tz-aware ``deleted_at`` column that ``source_repo`` filters on.

Backfill: every row whose ``deleted`` value is truthy by Python ``bool()`` (the
old repo test) gets ``deleted_at = now()``: the old flag kept no time, and
the table has no ``updated_at``. The ``deleted`` key is then removed from every
row that has it, a false one included, since nothing reads it any more.

Downgrade writes ``"deleted": true`` back into each deleted row's config_json
before dropping the column. A row that had ``"deleted": false`` comes back
without the key, which the old code read the same way.

No index: the table holds a few hundred rows at most.

The lineup pack now carries a source's ``deleted_at`` (lineup_exporter /
lineup_importer), so a deletion still reaches prod with the pack as the old
flag inside config_json did.
"""
import sqlalchemy as sa
from alembic import op

revision = "0069"
down_revision = "0068"
branch_labels = None
depends_on = None

# config_json is jsonb in the database (0001), whatever the model's JSON type says.
# Python bool() of the old value, per jsonb type.
_TRUTHY = (
    "CASE jsonb_typeof(config_json -> 'deleted') "
    "WHEN 'boolean' THEN (config_json ->> 'deleted')::boolean "
    "WHEN 'number' THEN (config_json ->> 'deleted')::numeric <> 0 "
    "WHEN 'string' THEN config_json ->> 'deleted' <> '' "
    "WHEN 'array' THEN jsonb_array_length(config_json -> 'deleted') > 0 "
    "WHEN 'object' THEN config_json -> 'deleted' <> '{}'::jsonb "
    "ELSE false END"
)
_HAS_KEY = "jsonb_typeof(config_json) = 'object' AND config_json ? 'deleted'"

BACKFILL_DELETED_AT_SQL = sa.text(
    f"UPDATE source SET deleted_at = now() WHERE {_HAS_KEY} AND {_TRUTHY}"
)

DROP_DELETED_KEY_SQL = sa.text(
    f"UPDATE source SET config_json = config_json - 'deleted' WHERE {_HAS_KEY}"
)

RESTORE_DELETED_KEY_SQL = sa.text(
    "UPDATE source SET config_json = config_json || '{\"deleted\": true}'::jsonb "
    "WHERE deleted_at IS NOT NULL"
)


def upgrade() -> None:
    op.add_column(
        "source",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.execute(BACKFILL_DELETED_AT_SQL)
    op.execute(DROP_DELETED_KEY_SQL)


def downgrade() -> None:
    op.execute(RESTORE_DELETED_KEY_SQL)
    op.drop_column("source", "deleted_at")
