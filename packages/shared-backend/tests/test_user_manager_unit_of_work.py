"""``PlatformBaseUserManager.unit_of_work``: what a hook writes in it is saved."""
import uuid
from collections.abc import AsyncIterator
from pathlib import Path
from types import SimpleNamespace

import pytest
import pytest_asyncio
from sqlalchemy import column, insert, select, table, text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from platform_shared.auth.user_manager import PlatformBaseUserManager

_NOTES = table("notes", column("body"))


@pytest_asyncio.fixture()
async def request_session(tmp_path: Path) -> AsyncIterator[AsyncSession]:
    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path / f'{uuid.uuid4().hex}.db'}")
    async with engine.begin() as connection:
        await connection.execute(text("CREATE TABLE notes (body TEXT)"))
    async with AsyncSession(engine, expire_on_commit=False) as session:
        yield session
    await engine.dispose()


def _manager(session: AsyncSession) -> PlatformBaseUserManager:
    return PlatformBaseUserManager(SimpleNamespace(session=session))


async def _saved(session: AsyncSession) -> list[str]:
    async with AsyncSession(session.bind) as other:
        return list((await other.execute(select(_NOTES.c.body))).scalars())


@pytest.mark.asyncio
async def test_what_is_written_is_committed(request_session: AsyncSession) -> None:
    await request_session.execute(select(_NOTES))

    async with _manager(request_session).unit_of_work() as db:
        assert not request_session.in_transaction()
        await db.execute(insert(_NOTES).values(body="kept"))

    assert await _saved(request_session) == ["kept"]


@pytest.mark.asyncio
async def test_a_failure_rolls_the_write_back(request_session: AsyncSession) -> None:
    with pytest.raises(RuntimeError, match="boom"):
        async with _manager(request_session).unit_of_work() as db:
            await db.execute(insert(_NOTES).values(body="dropped"))
            raise RuntimeError("boom")

    assert await _saved(request_session) == []
