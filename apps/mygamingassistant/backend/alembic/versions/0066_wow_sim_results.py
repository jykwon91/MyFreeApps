"""Add wow_sim_baseline and wow_sim_result: what the sim runner posts

Revision ID: 0066
Revises: 0065
Create Date: 2026-12-14

Two new, empty tables. A baseline is one guild member as they are (one row per
character); its results are the crafted items and enchants tried against it.
Both are derived data: downgrade drops them and the next sim run fills them
again.
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB, UUID

revision = "0066"
down_revision = "0065"
branch_labels = None
depends_on = None

# Frozen with the migration: the engine's equipment slots as they were on 2026-12-14.
_SLOTS = (
    "head", "neck", "shoulders", "cloak", "chest", "wrists", "gloves", "waist", "legs", "feet",
    "ring1", "ring2", "trinket1", "trinket2", "mainHand", "offHand", "twoHand", "shield", "ranged", "relic",
)


def _id() -> sa.Column:
    return sa.Column("id", UUID(as_uuid=True), server_default=sa.text("gen_random_uuid()"), primary_key=True)


def _timestamp(name: str) -> sa.Column:
    return sa.Column(name, sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False)


def upgrade() -> None:
    op.create_table(
        "wow_sim_baseline",
        _id(),
        sa.Column("guild_id", UUID(as_uuid=True), sa.ForeignKey("wow_guild.id", ondelete="CASCADE"), nullable=False),
        sa.Column(
            "character_id", UUID(as_uuid=True), sa.ForeignKey("wow_character.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("sheet_hash", sa.String(64), nullable=False),
        sa.Column("mode", sa.String(8), nullable=False),
        sa.Column("preset_id", sa.String(40), nullable=False),
        sa.Column("metrics", JSONB(), nullable=False),
        sa.Column("not_counted", JSONB(), nullable=False),
        sa.Column("cache_key", sa.String(64), nullable=False),
        sa.Column("computed_at", sa.DateTime(timezone=True), nullable=False),
        _timestamp("created_at"),
        _timestamp("updated_at"),
        sa.UniqueConstraint("character_id", name="uq_wowsimbaseline_character"),
        sa.CheckConstraint("mode IN ('dps', 'tank', 'healer')", name="ck_wowsimbaseline_mode"),
    )
    op.create_index("ix_wowsimbaseline_guild_id", "wow_sim_baseline", ["guild_id"])

    slot_list = ", ".join(f"'{slot}'" for slot in _SLOTS)
    op.create_table(
        "wow_sim_result",
        _id(),
        sa.Column(
            "baseline_id", UUID(as_uuid=True), sa.ForeignKey("wow_sim_baseline.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("slot", sa.String(10), nullable=False),
        sa.Column("kind", sa.String(8), nullable=False),
        sa.Column("candidate_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("crafters", JSONB(), nullable=False),
        sa.Column("needs", sa.String(200), nullable=True),
        sa.Column("verdict", sa.String(12), nullable=False),
        sa.Column("iterations", sa.Integer(), nullable=False),
        sa.Column("metrics", JSONB(), nullable=False),
        sa.Column("not_counted", JSONB(), nullable=False),
        sa.Column("cache_key", sa.String(64), nullable=False),
        sa.Column("computed_at", sa.DateTime(timezone=True), nullable=False),
        _timestamp("created_at"),
        _timestamp("updated_at"),
        sa.UniqueConstraint("baseline_id", "slot", "kind", "candidate_id", name="uq_wowsimresult_candidate"),
        sa.CheckConstraint(f"slot IN ({slot_list})", name="ck_wowsimresult_slot"),
        sa.CheckConstraint("kind IN ('item', 'enchant')", name="ck_wowsimresult_kind"),
        sa.CheckConstraint("verdict IN ('upgrade', 'trade_off', 'not_upgrade')", name="ck_wowsimresult_verdict"),
    )


def downgrade() -> None:
    op.drop_table("wow_sim_result")
    op.drop_index("ix_wowsimbaseline_guild_id", table_name="wow_sim_baseline")
    op.drop_table("wow_sim_baseline")
