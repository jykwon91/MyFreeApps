"""Guild milestones: keep only "all-dungeons", drop the profession firsts

Revision ID: 0063
Revises: 0062
Create Date: 2026-12-11

WHY. First to 300 in a profession isn't impressive enough for a title (operator,
2026-12-11); only the dungeon milestone stays, next to the hand-entered Race to 60.

UPGRADE deletes every ``wow_guild_milestone`` row that isn't "all-dungeons" and
narrows the key CHECK to it.

DOWNGRADE widens the CHECK again but CANNOT restore the deleted rows (nothing
claims profession milestones once the code is gone; re-running 0062's backfill
would be needed after redeploying the old code).
"""
from collections.abc import Sequence

from alembic import op

revision: str = "0063"
down_revision: str | None = "0062"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_CHECK = "ck_wowguildmilestone_key"
_TABLE = "wow_guild_milestone"
_ALL_DUNGEONS = "all-dungeons"
# Frozen with the migration: the keys 0062 allowed.
_PREVIOUS_KEYS = (
    _ALL_DUNGEONS, "max-firstaid", "max-blacksmithing", "max-leatherworking", "max-alchemy", "max-herbalism",
    "max-cooking", "max-mining", "max-tailoring", "max-engineering", "max-enchanting", "max-fishing", "max-skinning",
)


def _in_list(keys: Sequence[str]) -> str:
    return ", ".join(f"'{key}'" for key in keys)


def upgrade() -> None:
    op.execute(f"DELETE FROM {_TABLE} WHERE milestone_key <> '{_ALL_DUNGEONS}'")
    op.drop_constraint(_CHECK, _TABLE, type_="check")
    op.create_check_constraint(_CHECK, _TABLE, f"milestone_key IN ({_in_list((_ALL_DUNGEONS,))})")


def downgrade() -> None:
    op.drop_constraint(_CHECK, _TABLE, type_="check")
    op.create_check_constraint(_CHECK, _TABLE, f"milestone_key IN ({_in_list(_PREVIOUS_KEYS)})")
