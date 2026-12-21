"""Let ``extraction_logs`` record background discovery scoring as its own context

Discovery scoring used to log as ``job_analysis``, the same as a user's own fit
analysis, so the daily AI-spend reconciliation (which compares the interactive
quota's charges with real cost) counted spend the quota never charged.

Rows already logged as ``job_analysis`` by discovery scoring are kept as they are:
on downgrade the old check is restored ``NOT VALID``, so it only applies to new rows.

Revision ID: discscore261220
Revises: aiquota261220
Create Date: 2026-12-20
"""
from collections.abc import Sequence

from alembic import op

revision: str = "discscore261220"
down_revision: str | None = "aiquota261220"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_CHECK = "chk_extraction_log_context_type"
_OLD_CONTEXTS = (
    "'resume_parse','jd_parse','company_research','cover_letter','resume_tailor',"
    "'email_classify','job_analysis','other','resume_critique','resume_rewrite','jd_url_parse',"
    "'outreach_draft'"
)


def _give_up_rather_than_queue() -> None:
    """The constraint swap takes a lock on extraction_logs; fail the deploy rather than queue behind an
    open transaction and hold up every AI log insert behind it."""
    if op.get_bind().dialect.name == "postgresql":
        op.execute("SET LOCAL lock_timeout = '5s'")


def upgrade() -> None:
    _give_up_rather_than_queue()
    op.drop_constraint(_CHECK, "extraction_logs", type_="check")
    op.create_check_constraint(
        _CHECK, "extraction_logs", f"context_type IN ({_OLD_CONTEXTS},'discovery_score')",
    )


def downgrade() -> None:
    _give_up_rather_than_queue()
    op.drop_constraint(_CHECK, "extraction_logs", type_="check")
    op.create_check_constraint(
        _CHECK, "extraction_logs", f"context_type IN ({_OLD_CONTEXTS})", postgresql_not_valid=True,
    )
