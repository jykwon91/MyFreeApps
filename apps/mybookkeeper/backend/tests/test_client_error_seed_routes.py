"""The test-mode helpers the error-reporting E2E spec finds and deletes its reports with."""
import uuid
from collections.abc import Iterator
from contextlib import asynccontextmanager
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.system.client_error_report import ClientErrorReport
from app.test_helpers.client_error_seed import delete_client_error_reports, list_client_error_reports


@pytest.fixture(autouse=True)
def _helpers_on_the_test_session(db: AsyncSession) -> Iterator[None]:
    @asynccontextmanager
    async def _session():
        yield db

    with (
        patch("app.test_helpers.client_error_seed.AsyncSessionLocal", _session),
        patch("app.test_helpers.client_error_seed.unit_of_work", _session),
        patch.object(settings, "allow_test_admin_promotion", True),
    ):
        yield


async def _add(db: AsyncSession, message: str) -> None:
    db.add(ClientErrorReport(id=uuid.uuid4(), user_id=None, platform="web", kind="uncaught", message=message))
    await db.commit()


@pytest.mark.asyncio
async def test_lists_only_the_reports_carrying_the_marker(db: AsyncSession) -> None:
    await _add(db, "boom e2e-marker-1 here")
    await _add(db, "something else")

    [found] = await list_client_error_reports(message_contains="e2e-marker-1")

    assert found.message == "boom e2e-marker-1 here"


@pytest.mark.asyncio
async def test_a_marker_with_like_wildcards_matches_only_itself(db: AsyncSession) -> None:
    await _add(db, "plain message one")

    assert await list_client_error_reports(message_contains="%message%") == []


@pytest.mark.asyncio
async def test_deletes_the_marked_reports_and_leaves_the_rest(db: AsyncSession) -> None:
    await _add(db, "boom e2e-marker-2")
    await _add(db, "kept report")

    await delete_client_error_reports(message_contains="e2e-marker-2")

    remaining = (await db.execute(select(ClientErrorReport.message))).scalars().all()
    assert remaining == ["kept report"]


@pytest.mark.asyncio
async def test_a_delete_that_matches_nothing_is_a_404(db: AsyncSession) -> None:
    with pytest.raises(HTTPException) as raised:
        await delete_client_error_reports(message_contains="e2e-nothing-here")
    assert raised.value.status_code == 404


@pytest.mark.asyncio
async def test_off_outside_test_mode() -> None:
    with patch.object(settings, "allow_test_admin_promotion", False), pytest.raises(HTTPException) as raised:
        await list_client_error_reports(message_contains="e2e-marker-3")
    assert raised.value.status_code == 404
