"""``lock_user_scope`` keeps the lock keys the per-user locks had before it was shared."""
from __future__ import annotations

import uuid
from typing import Any

from app.repositories.people import linkedin_connection_repository


class _Recorder:
    def __init__(self) -> None:
        self.statements: list[str] = []

    async def execute(self, statement: Any) -> None:
        self.statements.append(str(statement.compile(compile_kwargs={"literal_binds": True})))


async def test_the_linkedin_import_lock_key_is_unchanged() -> None:
    user_id, db = uuid.UUID(int=7), _Recorder()
    await linkedin_connection_repository.lock_for_user(db, user_id)  # type: ignore[arg-type]
    assert db.statements == [
        f"SELECT pg_advisory_xact_lock(hashtextextended('linkedin_connections:{user_id}', 0)) AS pg_advisory_xact_lock_1",
    ]
