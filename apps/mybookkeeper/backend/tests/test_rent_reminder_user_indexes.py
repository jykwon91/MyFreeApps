"""Lock the user_id indexes on the rent reminder tables.

Both tables reference ``users`` with ``ON DELETE CASCADE`` on ``user_id``; without an index on it, deleting an
account reads each whole table. The suite builds its schema from the models, so the model and the migration are
checked separately, and on Postgres the migrated database is asked for the indexes.
"""
from __future__ import annotations

from pathlib import Path

import pytest
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

from app.models.rent.rent_reminder_plan import RentReminderPlan
from app.models.rent.rent_reminder_send import RentReminderSend
from tests.transaction_postgres_support import POSTGRES_URL, requires_postgres

MIGRATION_FILE = (
    Path(__file__).resolve().parent.parent / "alembic" / "versions" / "rentremuserix261227_index_rent_reminder_user_ids.py"
)

EXPECTED: list[tuple[type, str]] = [
    (RentReminderPlan, "ix_rent_reminder_plans_user_id"),
    (RentReminderSend, "ix_rent_reminder_sends_user_id"),
]


@pytest.mark.parametrize(("model", "name"), EXPECTED)
def test_model_declares_the_user_id_index(model: type, name: str) -> None:
    indexes = {ix.name: [c.name for c in ix.columns] for ix in model.__table__.indexes}  # type: ignore[attr-defined]
    assert indexes.get(name) == ["user_id"]


@pytest.mark.parametrize(("model", "name"), EXPECTED)
def test_migration_creates_and_drops_the_index(model: type, name: str) -> None:
    source = MIGRATION_FILE.read_text(encoding="utf-8")
    upgrade, downgrade = source.split("def upgrade()")[1].split("def downgrade()")
    assert f'("{name}", "{model.__tablename__}")' in source  # type: ignore[attr-defined]
    assert "op.create_index(name, table, [\"user_id\"])" in upgrade
    assert "op.drop_index(name, table_name=table)" in downgrade


def test_migration_chains_after_the_receipt_backoff_migration() -> None:
    assert 'down_revision: str | None = "rcptbackoff261221"' in MIGRATION_FILE.read_text(encoding="utf-8")


@requires_postgres
@pytest.mark.asyncio
@pytest.mark.parametrize(("model", "name"), EXPECTED)
async def test_migrated_database_has_the_index_on_user_id(model: type, name: str) -> None:
    engine = create_async_engine(POSTGRES_URL or "")
    try:
        async with engine.connect() as connection:
            definition = (
                await connection.execute(
                    text("SELECT indexdef FROM pg_indexes WHERE tablename = :table AND indexname = :name"),
                    {"table": model.__tablename__, "name": name},  # type: ignore[attr-defined]
                )
            ).scalar_one_or_none()
    finally:
        await engine.dispose()
    assert definition is not None
    assert definition.endswith("(user_id)")
