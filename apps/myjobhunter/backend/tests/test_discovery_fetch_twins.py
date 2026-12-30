"""A fetch cycle with twins: they count as neither saved postings nor failures.

A twin also confirms the stored row it duplicates is still listed, so a company
board's expiry sweep keeps a row whose own id was replaced by a repost.
"""
from __future__ import annotations

import logging
import uuid
from dataclasses import replace
from datetime import datetime, timezone

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.discovery.discovered_job import DiscoveredJob
from app.models.discovery.discovery_source import DiscoverySource
from app.services.discovery import discovery_fetch_service
from app.services.discovery.sources import greenhouse
from tests import audited_write_seeds as seeds
from tests.discovery_twin_cases import job_text, nelnet_postings


def _board_posting(job_id: int) -> dict:
    return greenhouse._normalize(
        {"id": job_id, "title": "Senior Software Engineer", "location": {"name": "Lincoln, NE"},
         "content": job_text("nelnet-onsite-swe", "nelnet")},
        company_name="Nelnet",
    )


async def _search(db: AsyncSession, source: str) -> DiscoverySource:
    owner = await seeds.user(db)
    search = DiscoverySource(user_id=owner.id, source=source, config={"board_token": "nelnet", "query": "x"})
    db.add(search)
    await db.commit()
    return search


def _serve(monkeypatch: pytest.MonkeyPatch, source: str, postings: list[dict]) -> None:
    if source == "greenhouse":
        async def _board(_config: dict) -> tuple[list[dict], str | None]:
            return postings, None

        monkeypatch.setattr(
            discovery_fetch_service, "_GREENHOUSE_ADAPTER",
            replace(discovery_fetch_service._GREENHOUSE_ADAPTER, fetch=_board),
        )
        return

    async def _fetch(_config: dict) -> list[dict]:
        return postings

    monkeypatch.setitem(
        discovery_fetch_service._ADAPTERS, source,
        replace(discovery_fetch_service._ADAPTERS[source], fetch=_fetch),
    )


async def _rows(db: AsyncSession, user_id: uuid.UUID) -> list[DiscoveredJob]:
    result = await db.execute(
        select(DiscoveredJob).where(DiscoveredJob.user_id == user_id).execution_options(populate_existing=True),
    )
    return list(result.scalars())


async def test_a_fetch_of_twins_succeeds_and_logs_them_once(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture,
) -> None:
    search = await _search(db, "jsearch")
    _serve(monkeypatch, "jsearch", nelnet_postings())

    with caplog.at_level(logging.INFO):
        result = await discovery_fetch_service.fetch_source(search.user_id, search.id)

    assert (result["status"], result["new_count"], result["updated_count"]) == ("success", 1, 0)
    [done] = [r.getMessage() for r in caplog.records if "discovery fetch done" in r.getMessage()]
    assert "new=1 updated=0 twins=6 failed=0" in done
    # Each copy judged a twin is logged with what it matched and on how much text.
    twins = [r.getMessage() for r in caplog.records if r.getMessage().startswith("discovery twin:")]
    assert [line.split()[2] for line in twins] == ["action=confirm"] * 6
    assert all("matched=jsearch/nel-0 containment=" in line for line in twins)
    assert "external_id=nel-1 " in twins[0] and " pairs=" in twins[0]
    assert len(await _rows(db, search.user_id)) == 1


async def test_a_board_row_whose_id_was_reposted_is_not_expired(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The board dropped id 1 and lists the same posting as id 2 in the same fetch."""
    search = await _search(db, "greenhouse")
    _serve(monkeypatch, "greenhouse", [_board_posting(1)])
    await discovery_fetch_service.fetch_source(search.user_id, search.id)

    _serve(monkeypatch, "greenhouse", [_board_posting(2)])
    await discovery_fetch_service.fetch_source(search.user_id, search.id)

    [row] = await _rows(db, search.user_id)
    assert (row.source_external_id, row.expired_at) == ("1", None)


async def test_a_board_posting_that_closed_comes_back_as_its_repost(
    db: AsyncSession, monkeypatch: pytest.MonkeyPatch,
) -> None:
    search = await _search(db, "greenhouse")
    other = {**_board_posting(50), "title": "Data Engineer"}  # keeps the listing non-empty
    _serve(monkeypatch, "greenhouse", [_board_posting(1), other])
    await discovery_fetch_service.fetch_source(search.user_id, search.id)
    _serve(monkeypatch, "greenhouse", [other])
    await discovery_fetch_service.fetch_source(search.user_id, search.id)
    [closed] = [row for row in await _rows(db, search.user_id) if row.source_external_id == "1"]
    assert closed.expired_at is not None
    scored_at = datetime(2026, 12, 1, tzinfo=timezone.utc)
    closed.score, closed.scored_at = 64, scored_at
    await db.commit()

    _serve(monkeypatch, "greenhouse", [_board_posting(2), other])
    result = await discovery_fetch_service.fetch_source(search.user_id, search.id)

    assert (result["new_count"], result["updated_count"]) == (0, 2)
    [row] = [row for row in await _rows(db, search.user_id) if row.id == closed.id]
    assert (row.source_external_id, row.expired_at, row.score) == ("2", None, 64)
