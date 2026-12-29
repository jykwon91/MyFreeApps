"""Let ``extraction_logs`` record a Tavily search as its own context

A company research's two Tavily searches were never counted: neither the real-spend ledger nor
``extraction_logs`` saw them, so the global AI ceiling and the daily reconciliation under-counted.
Each search is now a row of context ``tavily_search`` whose ``cost_usd`` is its credits priced.

On downgrade the old check is restored ``NOT VALID``, so it only applies to new rows and the
``tavily_search`` rows already written stay.

Revision ID: tavilyspend261228
Revises: salcur261221
Create Date: 2026-12-28
"""
from collections.abc import Sequence

from alembic import op

revision: str = "tavilyspend261228"
down_revision: str | None = "salcur261221"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

_CHECK = "chk_extraction_log_context_type"
_OLD_CONTEXTS = (
    "'resume_parse','jd_parse','company_research','cover_letter','resume_tailor',"
    "'email_classify','job_analysis','other','resume_critique','resume_rewrite','jd_url_parse',"
    "'outreach_draft','discovery_score'"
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
        _CHECK, "extraction_logs", f"context_type IN ({_OLD_CONTEXTS},'tavily_search')",
    )


def downgrade() -> None:
    _give_up_rather_than_queue()
    op.drop_constraint(_CHECK, "extraction_logs", type_="check")
    op.create_check_constraint(
        _CHECK, "extraction_logs", f"context_type IN ({_OLD_CONTEXTS})", postgresql_not_valid=True,
    )
