"""Let a place have no position

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-31

A place typed in with no location fix has no position; until now the phone saved it at 0,0. ``lat`` and ``lng``
become nullable. The range checks already pass on NULL; two new checks keep a position whole (both numbers or
neither) and keep it required for an OpenStreetMap place. Rows saved at exactly 0,0 by the phone's earlier
workaround are a typed-in place's "unknown": they become NULL.
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("place", "lat", existing_type=sa.Float(), nullable=True)
    op.alter_column("place", "lng", existing_type=sa.Float(), nullable=True)
    op.execute("UPDATE place SET lat = NULL, lng = NULL WHERE provider = 'manual' AND lat = 0 AND lng = 0")
    op.create_check_constraint("ck_place_coordinates_paired", "place", "(lat IS NULL) = (lng IS NULL)")
    op.create_check_constraint("ck_place_osm_has_coordinates", "place", "provider = 'manual' OR lat IS NOT NULL")


def downgrade() -> None:
    op.drop_constraint("ck_place_osm_has_coordinates", "place", type_="check")
    op.drop_constraint("ck_place_coordinates_paired", "place", type_="check")
    op.execute("UPDATE place SET lat = 0, lng = 0 WHERE lat IS NULL")
    op.alter_column("place", "lng", existing_type=sa.Float(), nullable=False)
    op.alter_column("place", "lat", existing_type=sa.Float(), nullable=False)
