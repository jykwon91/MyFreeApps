"""Production runs SERVE_ONLY=true and its phone app has no sign-in: reports still have to arrive."""
from collections.abc import AsyncIterator

import pytest_asyncio
from httpx import AsyncClient
from platform_shared.testing.scrub_proof_marker import scrub_proof_marker
from sqlalchemy import delete, select

from app.api import client_errors
from app.db.session import unit_of_work
from app.models.system.client_error_report import ClientErrorReport


@pytest_asyncio.fixture(autouse=True)
async def _fresh_limits() -> AsyncIterator[None]:
    client_errors.limits.reset()
    yield
    client_errors.limits.reset()


async def test_a_signed_out_report_is_stored_in_serve_only_mode(serve_only_client: AsyncClient) -> None:
    """The router holds the real unit_of_work, so the row is committed: read it back, then delete it."""
    marker = scrub_proof_marker("serve-only")
    response = await serve_only_client.post(
        "/errors", json={"platform": "android", "kind": "handled", "message": marker},
    )
    assert response.status_code == 204, response.text
    async with unit_of_work() as db:
        user_ids = (await db.execute(
            select(ClientErrorReport.user_id).where(ClientErrorReport.message == marker)
        )).scalars().all()
        await db.execute(delete(ClientErrorReport).where(ClientErrorReport.message == marker))
    assert user_ids == [None]
    async with unit_of_work() as db:
        left = (await db.execute(
            select(ClientErrorReport.id).where(ClientErrorReport.message == marker)
        )).scalars().all()
    assert left == []
