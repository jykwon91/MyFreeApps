"""``assert_models_match_migrations`` against a throwaway SQLite database, one migrated shape at a time."""
from __future__ import annotations

from collections.abc import AsyncIterator

import pytest
from sqlalchemy import Column, ForeignKey, Integer, MetaData, String, Table
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from platform_shared.testing.models_match_migrations import assert_models_match_migrations


def _models(*columns: Column) -> MetaData:
    metadata = MetaData()
    Table("thing", metadata, Column("id", Integer, primary_key=True), *columns)
    return metadata


@pytest.fixture
async def migrated() -> AsyncIterator[AsyncEngine]:
    """A database holding ``thing(id, kept)``: what the migrations built."""
    engine = create_async_engine("sqlite+aiosqlite://")
    async with engine.begin() as connection:
        await connection.run_sync(_models(Column("kept", String(20))).create_all)
    yield engine
    await engine.dispose()


async def test_matching_models_pass(migrated: AsyncEngine) -> None:
    await assert_models_match_migrations(migrated, _models(Column("kept", String(20))))


async def test_a_column_the_models_lack_names_the_column(migrated: AsyncEngine) -> None:
    with pytest.raises(AssertionError, match=r"\('remove_column', 'thing', 'kept'\)"):
        await assert_models_match_migrations(migrated, _models())


async def test_a_column_the_database_lacks_names_the_column(migrated: AsyncEngine) -> None:
    models = _models(Column("kept", String(20)), Column("extra", Integer))
    with pytest.raises(AssertionError, match=r"\('add_column', 'thing', 'extra'\)"):
        await assert_models_match_migrations(migrated, models)


async def test_a_type_change_names_the_column(migrated: AsyncEngine) -> None:
    with pytest.raises(AssertionError, match=r"\('modify_type', 'thing', 'kept'\)"):
        await assert_models_match_migrations(migrated, _models(Column("kept", Integer)))


async def test_known_drift_is_allowed(migrated: AsyncEngine) -> None:
    drift = {("remove_column", "thing", "kept"): "a migration is pending"}
    await assert_models_match_migrations(migrated, _models(), known_drift=drift)


async def test_known_drift_that_stopped_being_a_difference_fails(migrated: AsyncEngine) -> None:
    drift = {("remove_column", "thing", "kept"): "a migration is pending"}
    with pytest.raises(AssertionError, match="no longer a difference"):
        await assert_models_match_migrations(migrated, _models(Column("kept", String(20))), known_drift=drift)


async def test_include_object_hides_what_it_refuses(migrated: AsyncEngine) -> None:
    def refuse_kept(obj: object, name: str | None, type_: str, reflected: bool, compare_to: object) -> bool:
        return not (type_ == "column" and name == "kept")

    await assert_models_match_migrations(migrated, _models(), include_object=refuse_kept)


async def test_known_drift_for_one_unnamed_foreign_key_does_not_hide_another() -> None:
    engine = create_async_engine("sqlite+aiosqlite://")
    database = MetaData()
    Table("parent", database, Column("id", Integer, primary_key=True))
    Table("child", database, Column("id", Integer, primary_key=True), Column("a_id", Integer), Column("b_id", Integer))
    async with engine.begin() as connection:
        await connection.run_sync(database.create_all)
    models = MetaData()
    Table("parent", models, Column("id", Integer, primary_key=True))
    Table(
        "child",
        models,
        Column("id", Integer, primary_key=True),
        Column("a_id", Integer, ForeignKey("parent.id")),
        Column("b_id", Integer, ForeignKey("parent.id")),
    )
    drift = {("add_fk", "child", "(a_id)"): "a_id's foreign key needs a migration"}
    try:
        with pytest.raises(AssertionError, match=r"\('add_fk', 'child', '\(b_id\)'\)"):
            await assert_models_match_migrations(engine, models, known_drift=drift)
    finally:
        await engine.dispose()
