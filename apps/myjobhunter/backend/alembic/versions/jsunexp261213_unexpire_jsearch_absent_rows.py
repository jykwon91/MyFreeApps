"""Restore JSearch postings that were expired only for being absent from a fetch

Revision ID: jsunexp261213
Revises: collrepair261213
Create Date: 2026-12-13

A JSearch fetch holds one page of a ranked search, but every successful fetch
expired the stored postings it didn't return. This restores those discovered in
the last 7 days whose declared close date, if any, hasn't passed. Older rows
stay expired: there's no telling whether they are still open.

Data only. The downgrade does nothing: which rows were restored isn't recorded,
and expiring them again would repeat the bug.
"""
import logging
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "jsunexp261213"
down_revision: str | None = "collrepair261213"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

logger = logging.getLogger("alembic.runtime.migration")

_UNEXPIRE = sa.text(
    """
    UPDATE discovered_jobs
    SET expired_at = NULL, updated_at = now()
    WHERE source = 'jsearch'
      AND expired_at IS NOT NULL
      AND discovered_at >= now() - interval '7 days'
      AND (source_expires_at IS NULL OR source_expires_at > now())
    """
)


def upgrade() -> None:
    restored = op.get_bind().execute(_UNEXPIRE).rowcount
    logger.info("Restored %d JSearch posting(s) expired by absence", restored)


def downgrade() -> None:
    pass
