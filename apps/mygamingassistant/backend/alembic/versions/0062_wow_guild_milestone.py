"""Add wow_guild_milestone: who was first in a guild to clear every dungeon or max a profession

Revision ID: 0062
Revises: 0061
Create Date: 2026-12-11

WHY. The guild page now hands out permanent "first to ..." titles for things
every member will eventually reach (all dungeons cleared, a profession at
300), instead of ranking them on the Arena. One row per (guild, milestone);
the unique constraint makes the first insert win. ``first_seen_day`` is the
UTC day we first SAW the member meet it (not when they did).

BACKFILL. Existing history is read once: for each guild a milestone's holder
is the member whose stored daily row proves it on the earliest day, ties on
that day going to the row stored first (``created_at``, then character id).
Dungeons: ``dungeons_done`` at least 25, the number of dungeons with a
final-boss kill statistic when this migration was written
(``clearable_dungeon_count()``). Professions: a stored skill of 300 whose rank
cap is 300 too. A member currently in no guild is skipped. The service claims
new milestones from here on, so the backfill never runs again; re-running the
INSERT is harmless (``ON CONFLICT DO NOTHING``).

Downgrade drops the table (the records are lost; the next claims start over
from whoever is seen first again).
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0062"
down_revision: str | None = "0061"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Frozen with the migration: the keys and profession ids as they were on 2026-12-11.
_ALL_DUNGEONS = "all-dungeons"
_CLEARABLE_DUNGEONS = 25
_PROFESSION_SKILL_CAP = 300
_PROFESSIONS = {
    "max-firstaid": 129, "max-blacksmithing": 164, "max-leatherworking": 165, "max-alchemy": 171,
    "max-herbalism": 182, "max-cooking": 185, "max-mining": 186, "max-tailoring": 197,
    "max-engineering": 202, "max-enchanting": 333, "max-fishing": 356, "max-skinning": 393,
}
_KEYS = (_ALL_DUNGEONS, *_PROFESSIONS)


def backfill_sql() -> str:
    """The INSERT ... SELECT that fills the table from stored history (also run by the migration's test)."""
    professions = ", ".join(f"({profession_id}, '{key}')" for key, profession_id in _PROFESSIONS.items())
    return f"""
        WITH reached AS (
            SELECT c.guild_id, c.id AS character_id, m.day, m.created_at, '{_ALL_DUNGEONS}' AS milestone_key
            FROM wow_character_daily_metric m
            JOIN wow_character c ON c.id = m.character_id
            WHERE c.guild_id IS NOT NULL AND m.dungeons_done >= {_CLEARABLE_DUNGEONS}
            UNION ALL
            SELECT c.guild_id, c.id, m.day, m.created_at, p.milestone_key
            FROM wow_character_daily_metric m
            JOIN wow_character c ON c.id = m.character_id
            JOIN wow_character_profession_skill s ON s.daily_metric_id = m.id
            JOIN (VALUES {professions}) AS p(profession_id, milestone_key) ON p.profession_id = s.profession_id
            WHERE c.guild_id IS NOT NULL
              AND s.skill >= {_PROFESSION_SKILL_CAP} AND s.max_skill >= {_PROFESSION_SKILL_CAP}
        )
        INSERT INTO wow_guild_milestone (guild_id, milestone_key, character_id, first_seen_day)
        SELECT DISTINCT ON (guild_id, milestone_key) guild_id, milestone_key, character_id, day
        FROM reached
        ORDER BY guild_id, milestone_key, day, created_at, character_id
        ON CONFLICT ON CONSTRAINT uq_wowguildmilestone_guild_key DO NOTHING
        """


def upgrade() -> None:
    key_list = ", ".join(f"'{key}'" for key in _KEYS)
    op.create_table(
        "wow_guild_milestone",
        sa.Column("id", postgresql.UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("guild_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("milestone_key", sa.String(length=32), nullable=False),
        sa.Column("character_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("first_seen_day", sa.Date(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["guild_id"], ["wow_guild.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["character_id"], ["wow_character.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("guild_id", "milestone_key", name="uq_wowguildmilestone_guild_key"),
        sa.CheckConstraint(f"milestone_key IN ({key_list})", name="ck_wowguildmilestone_key"),
    )
    op.create_index("ix_wowguildmilestone_character_id", "wow_guild_milestone", ["character_id"])

    op.execute(sa.text(backfill_sql()))


def downgrade() -> None:
    op.drop_index("ix_wowguildmilestone_character_id", table_name="wow_guild_milestone")
    op.drop_table("wow_guild_milestone")
