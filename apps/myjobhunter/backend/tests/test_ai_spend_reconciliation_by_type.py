"""The daily reconciliation totals real spend of every context type, per type, and flags uncovered types.

Real Postgres: extraction_logs rows on yesterday, the estimate in the global counter.
"""
from __future__ import annotations

import logging
import uuid
from datetime import date, datetime, timezone

import pytest
from platform_shared.repositories.daily_quota_repo import try_consume_daily_quota_amount
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import GLOBAL_BUCKET, MICRO_USD_PER_USD, REAL_SPEND_BUCKET
from app.db.session import unit_of_work
from app.repositories.system import extraction_log_repository
from app.services.ai_usage import ai_spend_reconciliation
from app.services.ai_usage.cost_breakdown import format_cost_breakdown
from tests.fixture_types import UserFactory

_TODAY = date(2031, 6, 2)
_YESTERDAY = date(2031, 6, 1)


async def _log(db: AsyncSession, user_id: uuid.UUID, context_type: str, cost_usd: float, day: date = _YESTERDAY) -> None:
    await extraction_log_repository.create(
        db, user_id=user_id, context_type=context_type, context_id=None, model="claude-sonnet-4-6",
        input_tokens=1, output_tokens=1, cache_read_tokens=0, cache_write_tokens=0, cost_usd=cost_usd,
        duration_ms=1, status="success", error_message=None,
        created_at=datetime(day.year, day.month, day.day, 12, tzinfo=timezone.utc),
    )


async def _count(bucket: str, usd: float) -> None:
    async with unit_of_work() as db:
        await try_consume_daily_quota_amount(
            db, bucket=bucket, cap=10**9, amount=round(usd * MICRO_USD_PER_USD), day=_YESTERDAY,
        )


async def _estimate(usd: float) -> None:
    await _count(GLOBAL_BUCKET, usd)


async def _ledger(usd: float) -> None:
    await _count(REAL_SPEND_BUCKET, usd)


async def _reconcile(monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture) -> logging.LogRecord:
    monkeypatch.setattr(ai_spend_reconciliation, "_checked_for", None)
    with caplog.at_level(logging.INFO, logger=ai_spend_reconciliation.logger.name):
        await ai_spend_reconciliation.log_previous_day_once(_TODAY)
    [record] = [r for r in caplog.records if "reconciliation day=" in r.getMessage()]
    return record


async def test_every_type_counts_and_an_uncovered_type_warns(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    await _log(db, user_id, "job_analysis", 0.40)
    await _log(db, user_id, "job_analysis", 0.10)
    await _log(db, user_id, "discovery_score", 0.25)
    await _log(db, user_id, "cover_letter", 0.05)
    await _log(db, user_id, "job_analysis", 9.0, day=_TODAY)  # another day: not counted
    await _estimate(5.0)
    await _ledger(0.80)

    record = await _reconcile(monkeypatch, caplog)

    message = record.getMessage()
    assert record.levelno == logging.WARNING, "spend on a type no charge covers"
    assert "estimated_usd=5.00 real_usd=0.80 ledger_usd=0.80" in message
    assert "by_type=job_analysis=0.50 discovery_score=0.25 cover_letter=0.05" in message
    assert "unreconciled=cover_letter=0.05" in message


async def test_a_day_inside_its_estimate_with_covered_types_is_info(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    await _log(db, user_id, "resume_rewrite", 0.30)
    await _estimate(1.0)
    await _ledger(0.305)  # inside the rounding tolerance
    record = await _reconcile(monkeypatch, caplog)
    assert record.levelno == logging.INFO
    assert "real_usd=0.30 ledger_usd=0.30 by_type=resume_rewrite=0.30 unreconciled=none" in record.getMessage()


async def test_real_over_the_estimate_warns(
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    await _log(db, user_id, "resume_parse", 0.30)
    await _estimate(0.10)
    await _ledger(0.30)
    assert (await _reconcile(monkeypatch, caplog)).levelno == logging.WARNING


@pytest.mark.parametrize(("ledger_usd", "why"), [(0.20, "a reply's ledger write was lost"), (0.45, "a log row was lost")])
async def test_a_ledger_that_disagrees_with_the_logs_warns(
    ledger_usd: float, why: str,
    db: AsyncSession, user_factory: UserFactory, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    await _log(db, user_id, "resume_rewrite", 0.30)
    await _estimate(1.0)
    await _ledger(ledger_usd)
    record = await _reconcile(monkeypatch, caplog)
    assert record.levelno == logging.WARNING, why
    assert f"real_usd=0.30 ledger_usd={ledger_usd:.2f}" in record.getMessage()


def test_the_breakdown_orders_by_spend_then_name() -> None:
    assert format_cost_breakdown({}) == "none"
    assert format_cost_breakdown({"b": 0.1, "a": 0.1, "c": 2.0}) == "c=2.00 a=0.10 b=0.10"
