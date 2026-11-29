"""__APP_DISPLAY_NAME__ boots: its real lifespan runs to the end and the app then answers requests.

Every other test here skips the lifespan (an ASGI client doesn't run it) and
imports ``app.main`` only as far as the routes under test need. This one runs
what ``uvicorn app.main:app`` runs at boot: the settings checks, the audit
listener, the database prune, and the startup hook.
"""
from __future__ import annotations

from collections.abc import Iterator

import pytest
from httpx import ASGITransport, AsyncClient
from platform_shared.core.audit import reset_registry

from app.core.config import settings
from app.main import app


@pytest.fixture(autouse=True)
def _detach_audit_listener() -> Iterator[None]:
    """The lifespan attaches the audit listener; no other test should inherit it."""
    reset_registry()
    yield
    reset_registry()


@pytest.mark.asyncio
async def test_the_lifespan_runs_to_completion_and_the_app_answers(monkeypatch: pytest.MonkeyPatch) -> None:
    # MinIO isn't part of this check; the app's own skip flag turns off only its bucket check.
    monkeypatch.setattr(settings, "minio_skip_startup_check", True)

    async with app.router.lifespan_context(app):
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            response = await client.get("/version")

    assert response.status_code == 200
    assert set(response.json()) == {"commit", "timestamp"}
