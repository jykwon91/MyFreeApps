"""Add wow_raid_event.finished_rendered_at: the post shows the raid as finished

Revision ID: 0073
Revises: 0072
Create Date: 2026-12-28

The completion sweep used to mark a raid completed, commit, then re-render its post. A crash
between the commit and the render, or a Discord edit that failed, left the post showing "started"
for good, because nothing looked at a completed raid again. ``finished_rendered_at`` is stamped
only after Discord took the edit; the worker's finished-post sweep re-renders every completed raid
that has none (a re-edit is idempotent).

Completed raids already in the table are backfilled from ``updated_at``: their posts were rendered
(or not) before this existed, and re-editing every old post on deploy would be a burst of Discord
calls for no reason. The partial index holds only the raids still waiting, so it stays near-empty.
Downgrade drops the index and the column; nothing else reads it.
"""
import sqlalchemy as sa
from alembic import op

revision = "0073"
down_revision = "0072"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("wow_raid_event", sa.Column("finished_rendered_at", sa.DateTime(timezone=True), nullable=True))
    op.execute("UPDATE wow_raid_event SET finished_rendered_at = updated_at WHERE status = 'completed'")
    op.create_index(
        "ix_wowraidevent_finished_render_due",
        "wow_raid_event",
        ["starts_at"],
        postgresql_where=sa.text("status = 'completed' AND finished_rendered_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("ix_wowraidevent_finished_render_due", table_name="wow_raid_event")
    op.drop_column("wow_raid_event", "finished_rendered_at")
