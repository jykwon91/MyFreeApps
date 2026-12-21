"""GET /privacy tells learners the retention window the purge actually uses."""
from __future__ import annotations

import pytest
from httpx import AsyncClient

from app.core.config import settings


class TestPrivacy:
    @pytest.mark.asyncio
    async def test_reports_the_configured_window(
        self, user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        user = await user_factory()
        monkeypatch.setattr(settings, "ltutor_transcript_retention_days", 45)
        async with await as_user(user) as authed:
            resp = await authed.get("/privacy")
        assert resp.status_code == 200
        assert resp.json() == {"transcript_retention_days": 45}

    @pytest.mark.asyncio
    async def test_requires_auth(self, client: AsyncClient) -> None:
        assert (await client.get("/privacy")).status_code == 401
