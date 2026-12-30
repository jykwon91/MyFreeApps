"""A posting the database can't hold, and a fetch that can't be saved.

JSearch ids outgrew ``source_external_id VARCHAR(255)``: the upsert raised, the
whole batch rolled back together with the fetch row, and the saved search
showed nothing while every fetch failed.
"""
from __future__ import annotations

import logging
import secrets
import uuid
from typing import Any
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.discovery_source_failure_messages import (
    DISCOVERY_PARTIAL_SAVE_MESSAGE_TEMPLATE,
    DISCOVERY_SAVE_FAILED_MESSAGE,
)
from app.models.discovery.discovered_job import DiscoveredJob
from app.models.discovery.discovery_fetch import DiscoveryFetch
from app.repositories.discovery import discovery_posting_repository, discovery_repository

_LONG_ID = "eyJqb2JfdGl0bGUiOiJ" + "x" * 600
_LONG_PUBLISHER = "Careers at the " + "Very Long Publisher " * 5


def _job(job_id: str, **extra: Any) -> dict[str, Any]:
    return {
        "job_id": job_id,
        "job_title": f"Engineer {job_id[:12]}",
        "employer_name": "Acme",
        "job_description": f"Build {job_id}",
        **extra,
    }


def _serve(monkeypatch: pytest.MonkeyPatch, jobs: list[dict[str, Any]]) -> None:
    """Run the real adapter against a JSearch that returns ``jobs``."""
    monkeypatch.setattr(settings, "jsearch_api_key", "test-key")

    def handler(request: httpx.Request) -> httpx.Response:
        first_page = request.url.params.get("page", "1") == "1"
        return httpx.Response(200, json={"status": "OK", "data": {"jobs": jobs if first_page else []}})

    real_client = httpx.AsyncClient
    transport = httpx.MockTransport(handler)

    def client(*args: Any, **kwargs: Any) -> httpx.AsyncClient:
        # Only the adapter's client is replaced; the test client passes a transport.
        if "transport" in kwargs:
            return real_client(*args, **kwargs)
        return real_client(transport=transport)

    monkeypatch.setattr(httpx, "AsyncClient", client)


async def _create_source(authed: AsyncClient) -> str:
    created = await authed.post("/discover/sources", json={"source": "jsearch", "config": {"query": "x"}})
    return created.json()["id"]


async def _rows(db: AsyncSession) -> list[DiscoveredJob]:
    return list((await db.scalars(select(DiscoveredJob))).all())


async def _fetches(db: AsyncSession) -> list[DiscoveryFetch]:
    return list((await db.scalars(select(DiscoveryFetch))).all())


@pytest.mark.asyncio
async def test_long_job_id_and_publisher_are_saved_whole_and_deduplicated(
    client: AsyncClient, db: AsyncSession, user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
) -> None:
    _serve(monkeypatch, [_job(_LONG_ID, job_publisher=_LONG_PUBLISHER)])
    user = await user_factory()

    async with await as_user(user) as authed:
        source_id = await _create_source(authed)
        first = await authed.post(f"/discover/sources/{source_id}/refresh")
        second = await authed.post(f"/discover/sources/{source_id}/refresh")

    assert (first.status_code, first.json()["new_count"]) == (200, 1)
    assert (second.status_code, second.json()["updated_count"]) == (200, 1)
    [row] = await _rows(db)
    assert row.source_external_id == _LONG_ID
    assert row.source_publisher == _LONG_PUBLISHER.strip()


@pytest.mark.asyncio
async def test_long_location_is_saved_and_can_be_applied_to(
    client: AsyncClient, db: AsyncSession, user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """JSearch's city, state and country are joined; an application holds 200 characters."""
    _serve(monkeypatch, [_job("long-place", job_city="c" * 250, job_state="s" * 250, job_country="US")])
    user = await user_factory()

    async with await as_user(user) as authed:
        source_id = await _create_source(authed)
        refreshed = await authed.post(f"/discover/sources/{source_id}/refresh")
        [row] = await _rows(db)
        promoted = await authed.post(f"/discover/{row.id}/promote")

    assert refreshed.json()["new_count"] == 1
    assert len(row.location or "") == 300
    assert promoted.status_code == 201, promoted.text


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("bad_job", "logged"),
    [
        # Random, so it can't compress under the unique index's row limit.
        (_job(secrets.token_urlsafe(6000)), "uq_discovered_user_source_extid"),
    ],
    ids=["id-too-big-to-index"],
)
async def test_one_unsaveable_posting_does_not_sink_the_batch(
    client: AsyncClient,
    db: AsyncSession,
    user_factory,
    as_user,
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
    bad_job: dict[str, Any],
    logged: str,
) -> None:
    _serve(monkeypatch, [_job("good-1"), bad_job, _job("good-2")])
    user = await user_factory()
    expected = DISCOVERY_PARTIAL_SAVE_MESSAGE_TEMPLATE.format(failed=1)

    async with await as_user(user) as authed:
        source_id = await _create_source(authed)
        with caplog.at_level(logging.ERROR, logger=discovery_posting_repository.__name__):
            resp = await authed.post(f"/discover/sources/{source_id}/refresh")
        [source] = (await authed.get("/discover/sources")).json()

    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert (body["status"], body["new_count"], body["error_message"]) == ("partial", 2, expected)
    assert {row.source_external_id for row in await _rows(db)} == {"good-1", "good-2"}
    # A partial save keeps its message but is no failure: the "Fetch failed" badge reads consecutive_failures.
    assert (source["last_error_message"], source["consecutive_failures"]) == (expected, 0)
    [fetch] = await _fetches(db)
    assert (fetch.status, fetch.error_message) == ("partial", expected)
    [record] = [r for r in caplog.records if r.name == discovery_posting_repository.__name__]
    assert logged in record.getMessage()


@pytest.mark.asyncio
async def test_posting_whose_salary_overflows_the_column_is_saved_without_a_salary(
    client: AsyncClient, db: AsyncSession, user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """salary_min is NUMERIC(12, 2); the adapter drops a range the column can't hold."""
    _serve(monkeypatch, [_job("too-rich", job_min_salary=1e12), _job("edge", job_min_salary=9999999999.995)])
    user = await user_factory()

    async with await as_user(user) as authed:
        source_id = await _create_source(authed)
        resp = await authed.post(f"/discover/sources/{source_id}/refresh")

    assert (resp.status_code, resp.json()["status"], resp.json()["new_count"]) == (200, "success", 2)
    assert {(r.source_external_id, r.salary_min) for r in await _rows(db)} == {("too-rich", None), ("edge", None)}


@pytest.mark.asyncio
async def test_no_posting_saved_is_a_recorded_error(
    client: AsyncClient, db: AsyncSession, user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
) -> None:
    _serve(monkeypatch, [_job(secrets.token_urlsafe(6000))])
    user = await user_factory()

    async with await as_user(user) as authed:
        source_id = await _create_source(authed)
        resp = await authed.post(f"/discover/sources/{source_id}/refresh")
        [source] = (await authed.get("/discover/sources")).json()

    assert (resp.status_code, resp.json()["detail"]) == (500, DISCOVERY_SAVE_FAILED_MESSAGE)
    assert source["last_error_message"] == DISCOVERY_SAVE_FAILED_MESSAGE
    assert source["consecutive_failures"] == 1
    [fetch] = await _fetches(db)
    assert (fetch.status, fetch.error_message) == ("error", DISCOVERY_SAVE_FAILED_MESSAGE)


@pytest.mark.asyncio
async def test_a_failure_after_the_search_is_recorded_on_the_saved_search(
    client: AsyncClient, db: AsyncSession, user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Anything that rolls the fetch's transaction back still leaves a record."""
    _serve(monkeypatch, [_job("good-1")])
    user = await user_factory()

    async with await as_user(user) as authed:
        source_id = await _create_source(authed)
        with patch.object(
            discovery_repository, "mark_unseen_as_expired",
            new_callable=AsyncMock, side_effect=RuntimeError("boom"),
        ):
            resp = await authed.post(f"/discover/sources/{source_id}/refresh")
        [source] = (await authed.get("/discover/sources")).json()

    assert (resp.status_code, resp.json()["detail"]) == (500, DISCOVERY_SAVE_FAILED_MESSAGE)
    assert source["last_error_message"] == DISCOVERY_SAVE_FAILED_MESSAGE
    assert source["consecutive_failures"] == 1
    assert await _rows(db) == []
    [fetch] = await _fetches(db)
    assert (fetch.status, str(fetch.discovery_source_id)) == ("error", str(uuid.UUID(source_id)))
