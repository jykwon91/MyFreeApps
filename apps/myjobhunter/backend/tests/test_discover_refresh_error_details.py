"""POST /discover/sources/{id}/refresh never echoes an adapter's error text.

JSearch's transient and invalid-response errors carry httpx and response-body
text. The reply keeps its status and sends fixed copy; the text is logged.
"""
from __future__ import annotations

import logging
from unittest.mock import AsyncMock, patch

import httpx
import pytest
from httpx import AsyncClient

from app.core.config import settings
from app.core.discovery_refresh_messages import (
    DISCOVERY_FETCH_FAILED_DETAIL,
    DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL,
)
from app.core.discovery_source_failure_messages import (
    GREENHOUSE_BOARD_NOT_FOUND_MESSAGE,
    JSEARCH_REJECTED_MESSAGE_TEMPLATE,
    LEVER_COMPANY_NOT_FOUND_MESSAGE,
)
from app.services.discovery.sources.greenhouse import GreenhouseInvalidBoardError
from app.services.discovery.sources.jsearch import (
    JSearchInvalidResponseError,
    JSearchTransientError,
)
from app.services.discovery.sources.lever import LeverInvalidSlugError

_SEARCH_PATH = "app.services.discovery.discovery_fetch_service.jsearch.search"
_SECRET_TEXT = "connect to internal-proxy.svc.cluster.local:8443 failed"


async def _refresh_with(as_user, user, error: Exception):
    async with await as_user(user) as a:
        created = await a.post(
            "/discover/sources",
            json={"source": "jsearch", "config": {"query": "x"}},
        )
        source_id = created.json()["id"]
        with patch(_SEARCH_PATH, new_callable=AsyncMock, side_effect=error):
            return await a.post(f"/discover/sources/{source_id}/refresh")


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("error", "expected_detail"),
    [
        (JSearchTransientError(f"network error: {_SECRET_TEXT}"), DISCOVERY_UPSTREAM_UNAVAILABLE_DETAIL),
        (JSearchInvalidResponseError(f"JSearch returned non-JSON body: {_SECRET_TEXT}"), DISCOVERY_FETCH_FAILED_DETAIL),
    ],
)
async def test_refresh_502_sends_fixed_detail_and_logs_the_error(
    client: AsyncClient,
    user_factory,
    as_user,
    caplog: pytest.LogCaptureFixture,
    error: Exception,
    expected_detail: str,
) -> None:
    user = await user_factory()

    with caplog.at_level(logging.WARNING, logger="app.api.discover"):
        resp = await _refresh_with(as_user, user, error)

    assert resp.status_code == 502
    assert resp.json()["detail"] == expected_detail
    assert _SECRET_TEXT not in resp.text
    logged = [r for r in caplog.records if r.name == "app.api.discover"]
    assert any(r.exc_info and _SECRET_TEXT in str(r.exc_info[1]) for r in logged)


@pytest.mark.asyncio
async def test_refresh_rejected_by_jsearch_says_so_and_records_it(
    client: AsyncClient,
    user_factory,
    as_user,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A status the adapter doesn't single out, through the real adapter, used to be a 500."""
    monkeypatch.setattr(settings, "jsearch_api_key", "test-key")
    provider_text = "Endpoint '/search' does not exist"
    transport = httpx.MockTransport(
        lambda request: httpx.Response(404, json={"message": provider_text}),
    )
    real_client = httpx.AsyncClient
    expected = JSEARCH_REJECTED_MESSAGE_TEMPLATE.format(status=404)
    user = await user_factory()

    async with await as_user(user) as a:
        created = await a.post("/discover/sources", json={"source": "jsearch", "config": {"query": "x"}})
        source_id = created.json()["id"]
        with patch.object(httpx, "AsyncClient", lambda *args, **kw: real_client(transport=transport)):
            resp = await a.post(f"/discover/sources/{source_id}/refresh")
        [row] = (await a.get("/discover/sources")).json()

    assert resp.status_code == 502
    assert resp.json()["detail"] == expected
    assert provider_text not in resp.text
    assert row["last_error_message"] == expected
    assert row["consecutive_failures"] == 1


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("source", "config", "path", "error", "expected_detail"),
    [
        (
            "lever",
            {"company_slug": "acme"},
            "lever.fetch_postings",
            LeverInvalidSlugError(_SECRET_TEXT),
            LEVER_COMPANY_NOT_FOUND_MESSAGE,
        ),
        (
            "greenhouse",
            {"board_token": "acme"},
            "greenhouse.fetch_board",
            GreenhouseInvalidBoardError(_SECRET_TEXT),
            GREENHOUSE_BOARD_NOT_FOUND_MESSAGE,
        ),
    ],
)
async def test_refresh_other_board_failures_are_not_500s(
    client: AsyncClient,
    user_factory,
    as_user,
    source: str,
    config: dict,
    path: str,
    error: Exception,
    expected_detail: str,
) -> None:
    user = await user_factory()

    async with await as_user(user) as a:
        created = await a.post("/discover/sources", json={"source": source, "config": config})
        source_id = created.json()["id"]
        target = f"app.services.discovery.discovery_fetch_service.{path}"
        with patch(target, new_callable=AsyncMock, side_effect=error):
            resp = await a.post(f"/discover/sources/{source_id}/refresh")

    assert resp.status_code == 502
    assert resp.json()["detail"] == expected_detail
