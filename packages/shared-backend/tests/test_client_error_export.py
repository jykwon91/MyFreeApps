"""A user's own error reports, as each app's data export reads and writes them."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator

import pytest
import pytest_asyncio

from platform_shared.api.client_errors_router import CLIENT_ERRORS_PATH
from platform_shared.core.client_error_constants import CLIENT_ERROR_EXPORT_EXCLUDED_COLUMNS
from platform_shared.mappers.client_error_report_mapper import client_error_report_to_export_dict
from platform_shared.repositories import client_error_report_repo
from tests.client_errors_stack import USER_HEADER, ClientErrorsStack, StackBase, report_body, sqlite_engine


@pytest_asyncio.fixture()
async def stack() -> AsyncIterator[ClientErrorsStack]:
    built = ClientErrorsStack(sqlite_engine())
    async with built.engine.begin() as conn:
        await conn.run_sync(StackBase.metadata.create_all)
    yield built
    await built.close()


async def _send(stack: ClientErrorsStack, message: str, user_id: uuid.UUID | None) -> None:
    headers = {USER_HEADER: str(user_id)} if user_id else {}
    response = await stack.client.post(CLIENT_ERRORS_PATH, json=report_body(message=message), headers=headers)
    assert response.status_code == 204, response.text


@pytest.mark.anyio
async def test_only_the_users_own_reports_are_listed_oldest_first(stack: ClientErrorsStack) -> None:
    me, someone = uuid.uuid4(), uuid.uuid4()
    await _send(stack, "first", me)
    await _send(stack, "theirs", someone)
    await _send(stack, "signed out", None)
    await _send(stack, "second", me)

    async with stack.sessions() as db:
        mine = await client_error_report_repo.list_for_user(db, stack.model, me)

    assert [report.message for report in mine] == ["first", "second"]


@pytest.mark.anyio
async def test_an_exported_report_has_every_column_but_the_stack(stack: ClientErrorsStack) -> None:
    me = uuid.uuid4()
    await _send(stack, "mine", me)
    async with stack.sessions() as db:
        [report] = await client_error_report_repo.list_for_user(db, stack.model, me)

    exported = client_error_report_to_export_dict(report)

    columns = {column.name for column in stack.model.__table__.columns}
    assert set(exported) == columns - set(CLIENT_ERROR_EXPORT_EXCLUDED_COLUMNS)
    assert exported["user_id"] == str(me)
    assert exported["message"] == "mine"
    assert isinstance(exported["created_at"], str)
