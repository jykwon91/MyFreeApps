"""The yearly dollar floor against JSearch payloads in several currencies, stored in real Postgres.

Replays JSearch-shaped results through the real adapter, the real post-fetch
filter and the real upsert, then reads the saved rows back: only an underpaid
dollar posting is dropped; a pound, Canadian-dollar or currency-less figure is
kept with its currency stored as the source gave it.
"""
from __future__ import annotations

import uuid
from dataclasses import replace
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.discovery.discovered_job import DiscoveredJob
from app.models.discovery.discovery_source import DiscoverySource
from app.services.discovery import discovery_fetch_service
from app.services.discovery.sources import jsearch
from tests.http_support import client_with_handler
from tests.jsearch_support import ok_envelope, realistic_job

_FLOOR = 100_000


def _jobs() -> list[dict]:
    return [
        realistic_job(job_id="usd-ok", job_min_salary=150_000, job_salary_period="YEAR"),
        realistic_job(job_id="usd-low", job_min_salary=70_000, job_salary_period="YEAR"),
        realistic_job(
            job_id="gbp-low", job_min_salary=45_000, job_salary_period="YEAR",
            job_salary_currency="GBP", job_country="GB",
        ),
        realistic_job(
            job_id="cad-hourly", job_min_salary=40, job_salary_period="HOUR",
            job_salary_currency="CAD", job_country="CA",
        ),
        realistic_job(job_id="no-currency-low", job_min_salary=30_000, job_salary_period="YEAR", job_country="DE"),
        realistic_job(job_id="undisclosed"),
    ]


@pytest.mark.asyncio
async def test_only_an_underpaid_dollar_posting_is_dropped(
    db: AsyncSession, user_factory, monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = await user_factory()
    user_id = uuid.UUID(user["id"])
    source = DiscoverySource(user_id=user_id, source="jsearch", name="", config={"min_salary_usd": _FLOOR})
    db.add(source)
    await db.flush()

    async def _fetch(_config: dict) -> list[dict]:
        handler = lambda _request: httpx.Response(200, json=ok_envelope(_jobs()))  # noqa: E731
        with patch.object(httpx, "AsyncClient", lambda *a, **kw: client_with_handler(handler)):
            return await jsearch.search(query="x", api_key="test-key")

    monkeypatch.setitem(
        discovery_fetch_service._ADAPTERS,
        "jsearch",
        replace(discovery_fetch_service._ADAPTERS["jsearch"], fetch=_fetch),
    )

    result = await discovery_fetch_service.fetch_source(user_id, source.id)

    rows = (await db.execute(select(DiscoveredJob).where(DiscoveredJob.user_id == user_id))).scalars().all()
    stored = {r.source_external_id: (r.salary_currency, r.salary_period) for r in rows}
    assert result["fetched_count"] == 6
    assert stored == {
        "usd-ok": ("USD", "annual"),
        "gbp-low": ("GBP", "annual"),
        "cad-hourly": ("CAD", "hourly"),
        "no-currency-low": (None, "annual"),
        "undisclosed": ("USD", None),
    }
