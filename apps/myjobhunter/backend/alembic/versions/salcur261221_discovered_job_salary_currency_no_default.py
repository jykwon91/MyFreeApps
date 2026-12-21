"""Stop defaulting ``discovered_jobs.salary_currency`` to USD

JSearch postings from outside the US were stored as USD, and a posting whose
currency the adapter cannot tell (``None``) still took the column's 'USD'
default on insert, because SQLAlchemy leaves a ``None`` out of an INSERT when
the column has a server default. The fit scorer is now shown this value, so a
GBP salary labelled dollars is a wrong input.

The default is dropped (NULL now means "unknown") and existing JSearch rows are
recomputed from their stored payload: the payload's own currency code if it is
three letters, else the posting's country (US, CA, GB/UK, AU), else NULL.
Greenhouse and Lever rows keep 'USD' (they write it explicitly and carry no
salary amounts).

No column or constraint changes, but it does drop a column default. The backfill
runs first and rewrites only rows whose value changes; the default is dropped
last so the ACCESS EXCLUSIVE lock is held only for the instant ALTER. Downgrade
restores the default but does not restore the old USD values on JSearch rows
(they were not facts).

Revision ID: salcur261221
Revises: discscore261220
Create Date: 2026-12-21
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "salcur261221"
down_revision: str | None = "discscore261220"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_CURRENCY = """CASE
    WHEN jsonb_typeof(raw_payload -> 'job_salary_currency') = 'string'
         AND upper(btrim(raw_payload ->> 'job_salary_currency')) ~ '^[A-Z]{3}$'
        THEN upper(btrim(raw_payload ->> 'job_salary_currency'))
    WHEN upper(btrim(raw_payload ->> 'job_country')) = 'US' THEN 'USD'
    WHEN upper(btrim(raw_payload ->> 'job_country')) = 'CA' THEN 'CAD'
    WHEN upper(btrim(raw_payload ->> 'job_country')) IN ('GB', 'UK') THEN 'GBP'
    WHEN upper(btrim(raw_payload ->> 'job_country')) = 'AU' THEN 'AUD'
    ELSE NULL
END"""

_BACKFILL = f"""
UPDATE discovered_jobs
SET salary_currency = {_CURRENCY}
WHERE source = 'jsearch'
  AND salary_currency IS DISTINCT FROM {_CURRENCY}
"""


def _give_up_rather_than_queue() -> None:
    """Fail the deploy rather than queue behind an open transaction on discovered_jobs."""
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '5s'")


def upgrade() -> None:
    _give_up_rather_than_queue()
    op.execute(_BACKFILL)
    op.alter_column("discovered_jobs", "salary_currency", server_default=None)


def downgrade() -> None:
    _give_up_rather_than_queue()
    op.alter_column("discovered_jobs", "salary_currency", server_default=sa.text("'USD'"))
