"""Add lineup.classification_error_codes: the classifier's per-lineup flags

Revision ID: 0072
Revises: 0071
Create Date: 2026-12-27

On ingest the classifier reports stable code tokens with its answer
(``game_hint_override``, ``map_hint_override``, ``unresolved_slug:...``,
``cross_game_rejected:...``). They lived only in the reasoning prose and a
WARNING log, so a reviewer saw an empty target zone with no reason. The codes
are now stored on the lineup as a JSON list of strings so the review queue can
show them.

NOT NULL with a constant ``'[]'`` default: Postgres adds that without
rewriting the table, and every existing row reads as "no flags". Downgrade
drops the column and the flags with it.
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = "0072"
down_revision = "0071"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "lineup",
        sa.Column(
            "classification_error_codes",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )


def downgrade() -> None:
    op.drop_column("lineup", "classification_error_codes")
