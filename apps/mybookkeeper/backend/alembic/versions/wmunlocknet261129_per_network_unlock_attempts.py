"""Layered welcome-manual PIN limits: per (manual, client network), plus a freeze.

The lockout used to live only on ``welcome_manuals`` itself, so anyone holding a
share link could burn the five attempts and keep the manual locked for every
guest. Wrong guesses now lock out only the visitor's network, in
``welcome_manual_unlock_attempts``: one row per (manual, client network), keyed
by ``network_hmac``, a keyed SHA-256 of the IPv4 address or IPv6 /64 that
``client_network_key`` gives every per-client limit (no addresses are stored).
``misses_since_success`` is what a network's later success takes back off the
manual's count. Because many networks would each get their own budget, the
manual keeps one bound for all of them: ``failed_unlock_count`` now counts the
wrong PINs since the PIN was set (no longer reset by a success), and reaching
the cap sets the new ``share_frozen_at``, which refuses every unlock until the
host makes a new link or code. The new ``forgiven_unlock_count`` is how much of
the PIN's refund budget successes have spent, so refunds stay bounded.

Deploy order: the new image starts (``up -d``) and then runs ``alembic upgrade
head`` inside its container, so for a few seconds the new image runs against
the old schema and welcome-manual requests that load the manual fail
(``share_frozen_at`` and the new table don't exist yet). Nothing is written
wrongly in that window.

Expand only, for a REVERT deploy: ``unlock_locked_until`` is no longer mapped,
but the previous image maps it, so it stays until a later migration drops it
(``alembic/env.py`` keeps autogenerate from dropping it meanwhile). Running the
previous image on this schema (revert without downgrade) means:
  * frozen shares open again (it ignores ``share_frozen_at``);
  * ``failed_unlock_count`` goes back to its old meaning, a per-manual
    five-miss lockout reset by any success, so a count of 5 or more left here
    locks the manual for 15 minutes on its next wrong PIN, then starts at 0;
  * a share rotated or re-enabled meanwhile keeps any ``share_frozen_at``, so it
    is frozen again after rolling forward and needs a new link then;
  * its rotate doesn't delete attempt rows (it doesn't know the table) or zero
    ``forgiven_unlock_count``, so after rolling forward a network's success can
    take back misses it made against the previous PIN. That is bounded by the
    per-success cap and the PIN's refund budget, and a new code or link from the
    rolled-forward image clears both.
Values left by the previous image hold at most four misses, a harmless start
for the new count. Downgrade caps the count at four for the same reason.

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
        sa.Column("network_hmac", sa.String(64), nullable=False),
        sa.Column("failed_count", sa.SmallInteger(), nullable=False, server_default="0"),
        sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("misses_since_success", sa.SmallInteger(), nullable=False, server_default="0"),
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
            "manual_id", "network_hmac",
            name="uq_welcome_manual_unlock_attempts_manual_network",
        ),
    )
    op.add_column(
        "welcome_manuals",
        sa.Column("share_frozen_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "welcome_manuals",
        sa.Column("forgiven_unlock_count", sa.SmallInteger(), nullable=False, server_default="0"),
    )


def downgrade() -> None:
    _set_lock_timeout()
    # Back to the previous meaning (a five-miss lockout); a larger count would
    # lock the manual on its next wrong PIN.
    op.execute("UPDATE welcome_manuals SET failed_unlock_count = LEAST(failed_unlock_count, 4)")
    op.drop_column("welcome_manuals", "forgiven_unlock_count")
    op.drop_column("welcome_manuals", "share_frozen_at")
    op.drop_table("welcome_manual_unlock_attempts")
