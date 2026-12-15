"""Add focus and resistance to wow_sim_result: the sim's resistance fights

Revision ID: 0067
Revises: 0066
Create Date: 2026-12-14

A result is now judged for a focus: ``pve`` (the role's usual fights, every row
stored so far) or a school's resistance fight (``fire``, ``nature``, ``frost``).
The same change can be stored once per focus, so the unique key gains it.
``resistance`` is the member's resistance to the school with the change made,
set only for a resistance fight.
"""
import sqlalchemy as sa
from alembic import op

revision = "0067"
down_revision = "0066"
branch_labels = None
depends_on = None

# Frozen with the migration: the focuses as they were on 2026-12-14.
_FOCUSES = ("pve", "fire", "nature", "frost")


def upgrade() -> None:
    op.add_column(
        "wow_sim_result", sa.Column("focus", sa.String(8), nullable=False, server_default="pve"),
    )
    op.add_column("wow_sim_result", sa.Column("resistance", sa.Integer(), nullable=True))
    op.create_check_constraint(
        "ck_wowsimresult_focus", "wow_sim_result", "focus IN (" + ", ".join(f"'{f}'" for f in _FOCUSES) + ")",
    )
    op.drop_constraint("uq_wowsimresult_candidate", "wow_sim_result", type_="unique")
    op.create_unique_constraint(
        "uq_wowsimresult_candidate", "wow_sim_result", ["baseline_id", "focus", "slot", "kind", "candidate_id"],
    )


def downgrade() -> None:
    # Derived data: the resistance fights' rows go, and the next sim run posts them again. A baseline written
    # since holds fight metrics with a resistance the older code refuses to read, so it goes too (its results
    # with it) rather than break the guild's sim page.
    op.execute("DELETE FROM wow_sim_result WHERE focus <> 'pve'")
    op.execute(
        "DELETE FROM wow_sim_baseline b WHERE EXISTS "
        "(SELECT 1 FROM jsonb_array_elements(b.metrics) m WHERE m ? 'resistance')"
    )
    op.drop_constraint("uq_wowsimresult_candidate", "wow_sim_result", type_="unique")
    op.create_unique_constraint(
        "uq_wowsimresult_candidate", "wow_sim_result", ["baseline_id", "slot", "kind", "candidate_id"],
    )
    op.drop_constraint("ck_wowsimresult_focus", "wow_sim_result", type_="check")
    op.drop_column("wow_sim_result", "resistance")
    op.drop_column("wow_sim_result", "focus")
