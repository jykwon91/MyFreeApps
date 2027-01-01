"""Flag unfiled tax returns of organizations with a deactivated depreciable rental.

Deactivating a rental used to take its depreciation off Form 4562 and Schedule E.
It no longer does, but saved returns keep the old figures until they are
recomputed. Filed returns are not flagged.

Revision ID: propdeact270101
Revises: emailproof261230
"""
from alembic import op

revision = "propdeact270101"
down_revision = "emailproof261230"
branch_labels = None
depends_on = None

_FLAG_RETURNS = """
    UPDATE tax_returns SET needs_recompute = true
    WHERE status <> 'filed'
      AND EXISTS (
        SELECT 1 FROM properties AS p
        WHERE p.organization_id = tax_returns.organization_id
          AND NOT p.is_active
          AND p.classification = 'INVESTMENT'
          AND p.purchase_price IS NOT NULL
          AND p.date_placed_in_service IS NOT NULL
      )
"""


def upgrade() -> None:
    op.execute(_FLAG_RETURNS)


def downgrade() -> None:
    """Asking for a recompute changes nothing that needs undoing."""
