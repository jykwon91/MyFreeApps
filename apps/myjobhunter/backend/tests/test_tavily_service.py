"""Tests for the Tavily service — fail-loud + dev stub behavior.

These tests do NOT make real network calls. They patch settings and
httpx.AsyncClient to exercise the two key behaviors:

1. Fail-loud: TavilyNotConfiguredError raised when key is empty and not dev.
2. Dev stub: warning-logged stub response returned when key is empty + dev mode.
3. Happy path: results parsed correctly from a mocked Tavily response.
"""
from __future__ import annotations

import uuid
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from platform_shared.db.models.daily_usage_counter import DailyUsageCounter
from platform_shared.repositories.daily_quota_repo import utc_today
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.ai_quota_constants import AiCallKind
from app.core.config import settings
from app.services.integrations.tavily_service import (
    TavilyInvalidResponseError,
    TavilyNotConfiguredError,
    search_company,
    search_company_overview,
)
from tests.ai_budget_fixtures import charge_for
from tests.fixture_types import UserFactory

PaidSearch = dict[str, Any]


@pytest.fixture
async def paid(db: AsyncSession, user_factory: UserFactory) -> PaidSearch:
    """The budget, user and company a search is paid for with; today's counters start empty."""
    await db.execute(delete(DailyUsageCounter).where(DailyUsageCounter.day == utc_today()))
    await db.commit()
    user_id = uuid.UUID(str((await user_factory())["id"]))
    return {
        "budget": charge_for(user_id, AiCallKind.COMPANY_RESEARCH),
        "user_id": user_id,
        "context_id": uuid.uuid4(),
    }


# ---------------------------------------------------------------------------
# Fail-loud: key missing + NOT in dev
# ---------------------------------------------------------------------------


class TestTavilyFailLoud:
    @pytest.mark.asyncio
    async def test_raises_when_key_empty_and_not_dev(self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch) -> None:
        """search_company raises TavilyNotConfiguredError when key is absent."""
        monkeypatch.setattr(settings, "environment", "production")
        monkeypatch.setattr(settings, "tavily_api_key", "")

        with pytest.raises(TavilyNotConfiguredError):
            await search_company("Acme Corp", **paid)

    @pytest.mark.asyncio
    async def test_raises_when_env_is_production(self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch) -> None:
        """Explicitly production-flagged env still raises."""
        monkeypatch.setattr(settings, "environment", "production")
        monkeypatch.setattr(settings, "tavily_api_key", "")

        with pytest.raises(TavilyNotConfiguredError) as raised:
            await search_company("Acme Corp", **paid)
        assert "TAVILY_API_KEY" in str(raised.value)
        assert "development" not in str(raised.value)


# ---------------------------------------------------------------------------
# Dev stub mode
# ---------------------------------------------------------------------------


class TestTavilyDevStub:
    @pytest.mark.asyncio
    async def test_returns_stub_when_key_empty_and_dev(self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch) -> None:
        """Returns stub results (no network call) when in dev mode."""
        monkeypatch.setattr(settings, "environment", "development")
        monkeypatch.setattr(settings, "tavily_api_key", "")

        results = await search_company("TestCorp", **paid)

        assert isinstance(results, list)
        assert len(results) >= 1
        assert all("url" in r for r in results)
        assert all("source_type" in r for r in results)

    @pytest.mark.asyncio
    async def test_stub_source_types_are_valid(self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch) -> None:
        """Stub results use valid source_type values."""
        valid_types = {"glassdoor", "teamblind", "reddit", "levels", "payscale", "news", "official", "other"}
        monkeypatch.setattr(settings, "environment", "development")
        monkeypatch.setattr(settings, "tavily_api_key", "")

        results = await search_company("AnyCompany", **paid)

        for r in results:
            assert r["source_type"] in valid_types, f"Invalid source_type: {r['source_type']}"

    @pytest.mark.asyncio
    async def test_overview_returns_stub_when_key_empty_and_dev(self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch) -> None:
        monkeypatch.setattr(settings, "environment", "development")
        monkeypatch.setattr(settings, "tavily_api_key", "")

        results = await search_company_overview("TestCorp", **paid)

        assert len(results) >= 1
        assert all("url" in r for r in results)

    @pytest.mark.asyncio
    async def test_raises_when_environment_only_defaulted_to_development(
        self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch,
    ) -> None:
        """An env file without ENVIRONMENT defaults to "development"; that must
        not switch production to fake results."""
        monkeypatch.setattr(settings, "environment", "development")
        monkeypatch.setattr(type(settings), "environment_is_explicit", property(lambda _self: False))
        monkeypatch.setattr(settings, "tavily_api_key", "")

        with pytest.raises(TavilyNotConfiguredError):
            await search_company("Acme Corp", **paid)


# ---------------------------------------------------------------------------
# Happy path with mocked HTTP
# ---------------------------------------------------------------------------


class TestTavilyHappyPath:
    @pytest.mark.asyncio
    async def test_parses_results_correctly(self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch) -> None:
        """Results are parsed from the Tavily API response shape."""
        monkeypatch.setattr(settings, "tavily_api_key", "test-key-abc")
        monkeypatch.setattr(settings, "environment", "production")

        fake_response_data = {
            "results": [
                {
                    "url": "https://glassdoor.com/reviews/acme",
                    "title": "Acme Corp Reviews",
                    "content": "Great work-life balance.",
                    "score": 0.9,
                },
                {
                    "url": "https://reddit.com/r/cscareerquestions/acme",
                    "title": "Acme discussion",
                    "content": "Solid compensation.",
                    "score": 0.75,
                },
            ]
        }

        mock_response = MagicMock()
        mock_response.json.return_value = fake_response_data
        mock_response.raise_for_status = MagicMock()

        mock_client = AsyncMock()
        mock_client.post = AsyncMock(return_value=mock_response)
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)

        with patch("app.services.integrations.tavily_service.httpx.AsyncClient", return_value=mock_client):
            results = await search_company("Acme Corp", domain="acme.com", **paid)

        assert len(results) == 2
        assert results[0]["url"] == "https://glassdoor.com/reviews/acme"
        assert results[0]["source_type"] == "glassdoor"
        assert results[1]["source_type"] == "reddit"

    @pytest.mark.asyncio
    async def test_skips_results_without_url(self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch) -> None:
        """Results missing a URL are filtered out."""
        monkeypatch.setattr(settings, "tavily_api_key", "test-key-abc")
        monkeypatch.setattr(settings, "environment", "production")

        fake_response_data = {
            "results": [
                {"url": "https://glassdoor.com/reviews/acme", "title": "Valid", "content": "x", "score": 0.8},
                {"url": "", "title": "No URL", "content": "y", "score": 0.5},
                {"title": "Also no URL", "content": "z", "score": 0.3},
            ]
        }

        mock_response = MagicMock()
        mock_response.json.return_value = fake_response_data
        mock_response.raise_for_status = MagicMock()

        mock_client = AsyncMock()
        mock_client.post = AsyncMock(return_value=mock_response)
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)

        with patch("app.services.integrations.tavily_service.httpx.AsyncClient", return_value=mock_client):
            results = await search_company("Acme Corp", **paid)

        assert len(results) == 1
        assert results[0]["url"] == "https://glassdoor.com/reviews/acme"


# ---------------------------------------------------------------------------
# Malformed-body handling — 2xx with non-JSON body raises typed error
# ---------------------------------------------------------------------------


class TestTavilyMalformedBody:
    @pytest.mark.asyncio
    async def test_search_company_raises_typed_error_on_non_json_body(
        self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch
    ) -> None:
        """search_company raises TavilyInvalidResponseError (not bare ValueError) on truncated body."""
        monkeypatch.setattr(settings, "tavily_api_key", "test-key-abc")
        monkeypatch.setattr(settings, "environment", "production")

        mock_response = MagicMock()
        mock_response.json.side_effect = ValueError("No JSON object could be decoded")
        mock_response.content = b"not-json"
        mock_response.raise_for_status = MagicMock()

        mock_client = AsyncMock()
        mock_client.post = AsyncMock(return_value=mock_response)
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)

        with patch("app.services.integrations.tavily_service.httpx.AsyncClient", return_value=mock_client):
            with pytest.raises(TavilyInvalidResponseError):
                await search_company("Acme Corp", **paid)

    @pytest.mark.asyncio
    async def test_search_company_overview_raises_typed_error_on_non_json_body(
        self, monkeypatch: pytest.MonkeyPatch, paid: PaidSearch
    ) -> None:
        """search_company_overview raises TavilyInvalidResponseError (not bare ValueError) on truncated body."""
        monkeypatch.setattr(settings, "tavily_api_key", "test-key-abc")
        monkeypatch.setattr(settings, "environment", "production")

        mock_response = MagicMock()
        mock_response.json.side_effect = ValueError("No JSON object could be decoded")
        mock_response.content = b"not-json"
        mock_response.raise_for_status = MagicMock()

        mock_client = AsyncMock()
        mock_client.post = AsyncMock(return_value=mock_response)
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)

        with patch("app.services.integrations.tavily_service.httpx.AsyncClient", return_value=mock_client):
            with pytest.raises(TavilyInvalidResponseError):
                await search_company_overview("Acme Corp", **paid)
