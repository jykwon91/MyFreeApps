"""The two email fields can't be saved equal by two requests at once, on the real database.

Each change checks the other field before writing, so both must hold the
tenant's row while they do. SQLite ignores ``FOR UPDATE``: this needs Postgres,
``MBK_TEST_POSTGRES_URL`` set to an asyncpg URL of a database migrated with
``alembic upgrade head``. Skipped otherwise.
"""
import asyncio
import uuid
from collections.abc import AsyncIterator, Iterator
from contextlib import asynccontextmanager
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.applicants.applicant import Applicant
from app.repositories.applicants import applicant_lock_repo
from app.services.applicants import applicant_contact_service
from app.services.applicants.duplicate_contact_email_error import DuplicateContactEmailError
from tests.transaction_postgres_support import POSTGRES_URL, Workspace, open_workspace, requires_postgres

pytestmark = requires_postgres

_SHARED = "sonu@example.com"
# Long enough for a writer queued behind a lock to be seen waiting.
_WAIT = 0.6


@pytest_asyncio.fixture()
async def workspace() -> AsyncIterator[Workspace]:
    async with open_workspace(POSTGRES_URL or "") as ws:
        yield ws


@pytest.fixture(autouse=True)
def _service_uses_the_workspace(workspace: Workspace) -> Iterator[None]:
    @asynccontextmanager
    async def _unit_of_work() -> AsyncIterator[AsyncSession]:
        async with workspace.sessions() as db, db.begin():
            yield db

    with (
        patch.object(applicant_contact_service, "unit_of_work", _unit_of_work),
        patch.object(applicant_contact_service.applicant_service, "get_applicant", new=AsyncMock()),
    ):
        yield


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("first_field", "second_field"),
    [
        ("contact_email", "alternate_contact_email"),
        ("alternate_contact_email", "contact_email"),
    ],
)
async def test_the_second_change_waits_and_sees_the_first(
    workspace: Workspace, first_field: str, second_field: str,
) -> None:
    applicant_id = uuid.uuid4()
    scope = {"organization_id": workspace.org_id, "user_id": workspace.user_id}
    async with workspace.sessions() as db, db.begin():
        db.add(Applicant(id=applicant_id, stage="lease_signed", **scope))
    update = getattr(applicant_contact_service, f"update_{second_field}")

    async with workspace.sessions() as first, first.begin():
        row = await applicant_lock_repo.get_for_update(first, applicant_id=applicant_id, **scope)
        setattr(row, first_field, _SHARED)
        await first.flush()
        second = asyncio.create_task(update(applicant_id=applicant_id, **scope, **{second_field: _SHARED}))
        _, still_waiting = await asyncio.wait({second}, timeout=_WAIT)
        assert still_waiting, "the second change should wait for the row the first holds"

    with pytest.raises(DuplicateContactEmailError):
        await asyncio.wait_for(second, timeout=10)
    async with workspace.sessions() as db:
        saved = (await db.execute(select(Applicant).where(Applicant.id == applicant_id))).scalar_one()
    assert (getattr(saved, first_field), getattr(saved, second_field)) == (_SHARED, None)
