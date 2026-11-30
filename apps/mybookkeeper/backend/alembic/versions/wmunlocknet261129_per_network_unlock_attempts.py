"""Layered welcome-manual PIN limits: per (manual, client network), plus a freeze.

The lockout used to live only on ``welcome_manuals`` itself, so anyone holding a
share link could burn the five attempts and keep the manual locked for every
guest. Wrong guesses now lock out only the visitor's network, in
``welcome_manual_unlock_attempts``: one row per (manual, client network), the
IPv4 address or IPv6 /64 that ``client_network_key`` gives every per-client
limit. Because many networks would each get their own budget, the manual keeps
one bound for all of them: ``failed_unlock_count`` now counts the wrong PINs
since the PIN was set (it is no longer reset by a success), and reaching the
cap sets the new ``share_frozen_at``, which refuses every unlock until the host
issues a new PIN or link.

Expand only. ``unlock_locked_until`` is no longer read or mapped, but it stays
so the image still running during the deploy, which maps it, keeps working;
a later migration drops it. Rows left from the old meaning of
``failed_unlock_count`` hold at most four misses, a harmless start for the new
count.

Revision ID: wmunlocknet261129
Revises: clienterr261129
Create Date: 2026-11-29
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "wmunlocknet261129"
down_revision: str | None = "clienterr261129"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _set_lock_timeout() -> None:
    if op.get_bind().dialect.name == "postgresql":
        # Adding a column and a foreign key locks welcome_manuals; give up
        # rather than queue behind a long transaction.
        op.execute("SET LOCAL lock_timeout = '5s'")


def upgrade() -> None:
    _set_lock_timeout()
    op.create_table(
        "welcome_manual_unlock_attempts",
        sa.Column(
            "id", postgresql.UUID(as_uuid=True), primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "manual_id", postgresql.UUID(as_uuid=True),
            sa.ForeignKey("welcome_manuals.id", ondelete="CASCADE"), nullable=False,
        ),
        sa.Column("client_network", sa.String(45), nullable=False),
        sa.Column("failed_count", sa.SmallInteger(), nullable=False, server_default="0"),
        sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "updated_at", sa.DateTime(timezone=True), nullable=False,
            server_default=sa.func.now(),
        ),
        # Its index leads with manual_id, so it also serves the foreign key.
        sa.UniqueConstraint(
            "manual_id", "client_network",
            name="uq_welcome_manual_unlock_attempts_manual_network",
        ),
    )
    op.add_column(
        "welcome_manuals",
        sa.Column("share_frozen_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    _set_lock_timeout()
    op.drop_column("welcome_manuals", "share_frozen_at")
    op.drop_table("welcome_manual_unlock_attempts")
