"""Store discovered jobs' source id and publisher at any length

Revision ID: discid261213
Revises: cerrsignedout261201
Create Date: 2026-12-13

JSearch ``job_id`` values outgrew ``source_external_id VARCHAR(255)``. Every
fetch that returned one failed with ``value too long``, so nothing was saved.
The id is the provider's and is the dedup key, so it can't be cut short.
``source_publisher VARCHAR(50)`` is free provider text with the same risk.

VARCHAR to TEXT is binary compatible: Postgres rewrites neither the table nor
the unique index. The downgrade fails, rather than truncating, once a longer
value has been stored.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "discid261213"
down_revision: str | None = "cerrsignedout261201"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_TABLE = "discovered_jobs"


def upgrade() -> None:
    op.alter_column(
        _TABLE, "source_external_id",
        existing_type=sa.String(255), type_=sa.Text(), existing_nullable=False,
    )
    op.alter_column(
        _TABLE, "source_publisher",
        existing_type=sa.String(50), type_=sa.Text(), existing_nullable=True,
    )


def downgrade() -> None:
    op.alter_column(
        _TABLE, "source_publisher",
        existing_type=sa.Text(), type_=sa.String(50), existing_nullable=True,
    )
    op.alter_column(
        _TABLE, "source_external_id",
        existing_type=sa.Text(), type_=sa.String(255), existing_nullable=False,
    )
