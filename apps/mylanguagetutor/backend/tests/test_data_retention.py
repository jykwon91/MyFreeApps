"""GET /data-retention tells learners the retention window the purge actually uses."""
from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import auth_backend
from app.core.config import settings
from app.main import app
from app.models.user.user import User


class TestDataRetention:
    @pytest.mark.asyncio
    async def test_reports_the_configured_window(
        self, user_factory, as_user, monkeypatch: pytest.MonkeyPatch,
    ) -> None:
        user = await user_factory()
        monkeypatch.setattr(settings, "ltutor_transcript_retention_days", 45)
        async with await as_user(user) as authed:
            resp = await authed.get("/data-retention")
        assert resp.status_code == 200
        assert resp.json() == {"transcript_retention_days": 45}

    @pytest.mark.asyncio
    async def test_requires_auth(self, client: AsyncClient) -> None:
        assert (await client.get("/data-retention")).status_code == 401

    @pytest.mark.asyncio
    async def test_unverified_user_is_refused(self, user_factory, db: AsyncSession) -> None:
        """Login won't hand an unverified user a token, so mint one: the router's own check must still refuse it."""
        user = await user_factory(verified=False)
        row = (await db.execute(select(User).where(User.email == user["email"]))).scalar_one()
        token = await auth_backend.get_strategy().write_token(row)

        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as anonymous:
            resp = await anonymous.get("/data-retention", headers={"Authorization": f"Bearer {token}"})

        assert resp.status_code == 403
