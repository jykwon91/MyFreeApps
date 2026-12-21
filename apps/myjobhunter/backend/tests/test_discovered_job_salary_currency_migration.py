"""The ``salcur261221`` migration recomputes JSearch salary currencies from their payloads."""
from __future__ import annotations

import importlib.util
import uuid
from pathlib import Path
from types import ModuleType

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import Connection, select
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from app.models.discovery.discovered_job import DiscoveredJob

_MIGRATION = (
    Path(__file__).parent.parent / "alembic" / "versions" / "salcur261221_discovered_job_salary_currency_no_default.py"
)


def _load_migration() -> ModuleType:
    spec = importlib.util.spec_from_file_location("salcur261221", _MIGRATION)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _upgrade(conn: Connection) -> None:
    with Operations.context(MigrationContext.configure(conn)):
        _load_migration().upgrade()


@pytest.mark.asyncio
async def test_upgrade_recomputes_jsearch_currency_and_leaves_other_sources(
    db: AsyncSession, db_engine: AsyncEngine, user_factory,
) -> None:
    user_id = uuid.UUID((await user_factory())["id"])
    cases: dict[str, tuple[str, dict, str | None]] = {
        "declared": ("jsearch", {"job_salary_currency": " eur ", "job_country": "US"}, "EUR"),
        "declared-invalid": ("jsearch", {"job_salary_currency": "pounds", "job_country": "GB"}, "GBP"),
        "us": ("jsearch", {"job_country": "us"}, "USD"),
        "canada": ("jsearch", {"job_country": "CA"}, "CAD"),
        "uk-alias": ("jsearch", {"job_country": "UK"}, "GBP"),
        "australia": ("jsearch", {"job_country": "AU"}, "AUD"),
        "germany": ("jsearch", {"job_country": "DE"}, None),
        "no-payload-fields": ("jsearch", {}, None),
        "numeric-currency": ("jsearch", {"job_salary_currency": 123, "job_country": "CA"}, "CAD"),
        "object-currency": ("jsearch", {"job_salary_currency": {"code": "EUR"}, "job_country": "GB"}, "GBP"),
        "numeric-currency-no-country": ("jsearch", {"job_salary_currency": 840}, None),
        "already-correct": ("jsearch", {"job_country": "US"}, "USD"),
        "greenhouse": ("greenhouse", {"job_country": "DE"}, "USD"),
    }
    for external_id, (source, payload, _) in cases.items():
        db.add(DiscoveredJob(
            user_id=user_id, source=source, source_external_id=external_id,
            title="Engineer", company_name="Acme", salary_currency="USD", raw_payload=payload,
        ))
    # A SQL NULL payload (not a JSON null) reaches the backfill too.
    db.add(DiscoveredJob(
        user_id=user_id, source="jsearch", source_external_id="sql-null-payload",
        title="Engineer", company_name="Acme", salary_currency="USD", raw_payload=None,
    ))
    cases["sql-null-payload"] = ("jsearch", {}, None)
    await db.commit()

    async with db_engine.begin() as conn:
        await conn.run_sync(_upgrade)

    db.expire_all()
    rows = await db.execute(
        select(DiscoveredJob.source_external_id, DiscoveredJob.salary_currency).where(
            DiscoveredJob.user_id == user_id,
        ),
    )
    assert dict(rows.all()) == {key: expected for key, (_, _, expected) in cases.items()}
