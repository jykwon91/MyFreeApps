"""The comparison of a model's partial-index ``WHERE`` with a migrated database's, on a real Postgres."""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator, Awaitable, Callable
from dataclasses import dataclass

import pytest
from sqlalchemy import Boolean, Column, DateTime, Index, Integer, MetaData, String, Table, func, text
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from platform_shared.testing.index_predicate_finding import INDEX_PREDICATE_OPERATION
from platform_shared.testing.migrated_database import migrated_database_url
from platform_shared.testing.models_match_migrations import (
    assert_models_match_migrations,
    model_migration_differences,
)
from tests.postgres_test_url import POSTGRES_URL_ENV

_INDEX = "uq_probe_owner"

# (what the database's index says, what the model says, whether they are the same condition)
_CASES = [
    pytest.param("status = 'owner'", "status = 'owner'", True, id="identical"),
    pytest.param("status = 'owner'", "status='owner'", True, id="whitespace"),
    pytest.param("status = 'owner'", "(status = 'owner')", True, id="redundant-parentheses"),
    pytest.param("status = 'owner'", "status = 'owner'::text", True, id="cast-spelt-out"),
    pytest.param("active", "active = true", False, id="boolean-spelt-out-is-another-text-for-postgres"),
    pytest.param("NOT active", "active = false", False, id="negation-spelt-out-is-another-text-for-postgres"),
    pytest.param("status = 'owner'", "status = 'admin'", False, id="value-changed"),
    pytest.param("status = 'owner'", "status <> 'owner'", False, id="operator-changed"),
    pytest.param("status = 'owner'", "status = 'Owner'", False, id="literal-case"),
    pytest.param("status = 'owner'", "status IN ('owner', 'admin')", False, id="value-added"),
    pytest.param("status = 'owner' AND active", "status = 'owner'", False, id="conjunct-dropped"),
    pytest.param("status = 'owner'", "status = 'owner' AND active", False, id="conjunct-added"),
    pytest.param("status = 'owner' OR active", "status = 'owner' AND active", False, id="and-or"),
    pytest.param("active AND (status = 'a' OR rank > 1)", "(active AND status = 'a') OR rank > 1", False, id="grouping"),
    pytest.param("status = 'owner'", "rank = 1", False, id="column-changed"),
    pytest.param("rank > 1", "rank >= 1", False, id="comparison-changed"),
    pytest.param("status IS NULL", "status IS NOT NULL", False, id="null-test-flipped"),
]


@dataclass(frozen=True)
class ProbeTable:
    name: str
    engine: AsyncEngine


MakeTable = Callable[[str | None], Awaitable[ProbeTable]]


@pytest.fixture
async def engine() -> AsyncIterator[AsyncEngine]:
    created = create_async_engine(migrated_database_url(POSTGRES_URL_ENV))
    yield created
    await created.dispose()


@pytest.fixture
async def make_table(engine: AsyncEngine) -> AsyncIterator[MakeTable]:
    """Create a table whose index has a given condition (a full index for None); drop them when the test ends."""
    created: list[str] = []

    async def make(predicate: str | None) -> ProbeTable:
        name = f"index_drift_{uuid.uuid4().hex[:12]}"
        where = "" if predicate is None else f" WHERE {predicate}"
        async with engine.begin() as connection:
            await connection.exec_driver_sql(
                f"CREATE TABLE {name} (id integer PRIMARY KEY, status varchar(20), active boolean, rank integer, exp timestamptz)"
            )
            await connection.exec_driver_sql(f"CREATE UNIQUE INDEX {_INDEX} ON {name} (status){where}")
        created.append(name)
        return ProbeTable(name, engine)

    yield make
    async with engine.begin() as connection:
        for name in created:
            await connection.exec_driver_sql(f"DROP TABLE {name}")


def _metadata(table: str, predicate: str | text | None) -> MetaData:
    metadata = MetaData()
    columns = Table(
        table,
        metadata,
        Column("id", Integer, primary_key=True),
        Column("status", String(20)),
        Column("active", Boolean),
        Column("rank", Integer),
        Column("exp", DateTime(timezone=True)),
    )
    where = text(predicate) if isinstance(predicate, str) else predicate
    Index(_INDEX, columns.c.status, unique=True, postgresql_where=where)
    return metadata


async def _differences(engine: AsyncEngine, metadata: MetaData, **kwargs: object) -> list[tuple[str, str | None, str | None]]:
    async with engine.connect() as connection:
        found = await connection.run_sync(model_migration_differences, metadata, **kwargs)
    return [difference for difference in found if difference[1] in metadata.tables]


@pytest.mark.parametrize(("database", "model", "same"), _CASES)
async def test_each_changed_condition_is_found_and_each_respelling_is_not(make_table: MakeTable, database: str, model: str, same: bool) -> None:
    probe = await make_table(database)
    found = await _differences(probe.engine, _metadata(probe.name, model))
    assert found == ([] if same else [(INDEX_PREDICATE_OPERATION, probe.name, _INDEX)])


async def test_a_condition_the_database_lacks_is_found(make_table: MakeTable) -> None:
    probe = await make_table(None)
    assert await _differences(probe.engine, _metadata(probe.name, "status = 'owner'")) == [
        (INDEX_PREDICATE_OPERATION, probe.name, _INDEX)
    ]


async def test_a_condition_the_models_lack_is_found(make_table: MakeTable) -> None:
    probe = await make_table("status = 'owner'")
    assert await _differences(probe.engine, _metadata(probe.name, None)) == [(INDEX_PREDICATE_OPERATION, probe.name, _INDEX)]


async def test_a_full_index_on_both_sides_is_not_a_difference(make_table: MakeTable) -> None:
    probe = await make_table(None)
    assert await _differences(probe.engine, _metadata(probe.name, None)) == []


async def test_a_model_condition_on_a_column_the_database_lacks_is_a_difference(make_table: MakeTable) -> None:
    probe = await make_table("status = 'owner'")
    assert await _differences(probe.engine, _metadata(probe.name, "no_such_column = 1")) == [
        (INDEX_PREDICATE_OPERATION, probe.name, _INDEX)
    ]


async def test_a_model_condition_given_as_a_plain_string_is_compared(make_table: MakeTable) -> None:
    probe = await make_table("status = 'owner'")
    metadata = _metadata(probe.name, None)
    (index,) = metadata.tables[probe.name].indexes
    index.dialect_options["postgresql"]["where"] = "status = 'admin'"
    assert await _differences(probe.engine, metadata) == [(INDEX_PREDICATE_OPERATION, probe.name, _INDEX)]


async def test_an_index_the_include_object_hook_refuses_is_not_compared(make_table: MakeTable) -> None:
    probe = await make_table("status = 'owner'")

    def refuse_the_index(obj: object, name: str | None, type_: str, reflected: bool, compare_to: object) -> bool:
        return not (type_ == "index" and name == _INDEX)

    assert await _differences(probe.engine, _metadata(probe.name, "status = 'admin'"), include_object=refuse_the_index) == []


async def test_assert_models_match_migrations_names_the_index(make_table: MakeTable) -> None:
    probe = await make_table("status = 'owner'")
    with pytest.raises(AssertionError, match=rf"\('{INDEX_PREDICATE_OPERATION}', '{probe.name}', '{_INDEX}'\)"):
        await assert_models_match_migrations(probe.engine, _metadata(probe.name, "status = 'admin'"))


async def test_known_drift_allows_a_changed_condition_and_goes_stale_when_it_is_fixed(make_table: MakeTable) -> None:
    probe = await make_table("status = 'owner'")
    drift = {(INDEX_PREDICATE_OPERATION, probe.name, _INDEX): "a migration is pending"}
    await assert_models_match_migrations(probe.engine, _metadata(probe.name, "status = 'admin'"), known_drift=drift)
    with pytest.raises(AssertionError, match="no longer a difference"):
        await assert_models_match_migrations(probe.engine, _metadata(probe.name, "status = 'owner'"), known_drift=drift)


async def test_a_schema_qualified_model_table_is_refused(engine: AsyncEngine) -> None:
    metadata = MetaData()
    Table("t", metadata, Column("id", Integer, primary_key=True), schema="other")
    async with engine.connect() as connection:
        with pytest.raises(ValueError, match="schema-qualified"):
            await connection.run_sync(model_migration_differences, metadata)


def _with_clause(table: str, build: Callable[[Table], object]) -> MetaData:
    metadata = _metadata(table, None)
    (index,) = metadata.tables[table].indexes
    index.dialect_options["postgresql"]["where"] = build(metadata.tables[table])
    return metadata


_REJECTED = {
    "type-error": lambda t: text("status = 1"),
    "not-immutable": lambda t: t.c.exp > func.now(),
}


@pytest.mark.parametrize("build", list(_REJECTED.values()), ids=list(_REJECTED))
async def test_a_condition_postgres_rejects_is_a_difference_against_a_full_index(make_table: MakeTable, build) -> None:
    probe = await make_table(None)
    found = await _differences(probe.engine, _with_clause(probe.name, build))
    assert found == [(INDEX_PREDICATE_OPERATION, probe.name, _INDEX)]


async def test_a_condition_postgres_rejects_is_a_difference_against_a_partial_index(make_table: MakeTable) -> None:
    probe = await make_table("status = 'owner'")
    found = await _differences(probe.engine, _with_clause(probe.name, lambda t: text("status = 1")))
    assert found == [(INDEX_PREDICATE_OPERATION, probe.name, _INDEX)]


async def test_an_enum_value_only_the_model_has_is_a_difference_against_a_full_index(engine: AsyncEngine) -> None:
    suffix = uuid.uuid4().hex[:12]
    table, kind = f"index_drift_{suffix}", f"mood_{suffix}"
    async with engine.begin() as connection:
        await connection.exec_driver_sql(f"CREATE TYPE {kind} AS ENUM ('happy')")
        await connection.exec_driver_sql(f"CREATE TABLE {table} (id integer PRIMARY KEY, m {kind})")
        await connection.exec_driver_sql(f"CREATE INDEX {_INDEX} ON {table} (m)")
    try:
        metadata = MetaData()
        columns = Table(table, metadata, Column("id", Integer, primary_key=True), Column("m", String))
        Index(_INDEX, columns.c.m, postgresql_where=text("m = 'angry'"))
        found = await _differences(engine, metadata)
        assert (INDEX_PREDICATE_OPERATION, table, _INDEX) in found
    finally:
        async with engine.begin() as connection:
            await connection.exec_driver_sql(f"DROP TABLE {table}")
            await connection.exec_driver_sql(f"DROP TYPE {kind}")


async def test_a_condition_that_qualifies_its_columns_with_the_table_name_is_compared(make_table: MakeTable) -> None:
    probe = await make_table("status IS NULL")
    same = _with_clause(probe.name, lambda t: text(f"{probe.name}.status IS NULL"))
    assert await _differences(probe.engine, same) == []
    other = _with_clause(probe.name, lambda t: text(f"{probe.name}.status IS NOT NULL"))
    assert await _differences(probe.engine, other) == [(INDEX_PREDICATE_OPERATION, probe.name, _INDEX)]


async def test_the_failure_message_shows_both_conditions(make_table: MakeTable) -> None:
    probe = await make_table("status = 'owner'")
    with pytest.raises(AssertionError) as raised:
        await assert_models_match_migrations(probe.engine, _metadata(probe.name, "status = 'admin'"))
    assert f"{probe.name}.{_INDEX}: model has " in str(raised.value)
    assert "admin" in str(raised.value)
    assert "owner" in str(raised.value)


async def test_a_rejected_condition_is_named_as_such(make_table: MakeTable) -> None:
    probe = await make_table(None)
    with pytest.raises(AssertionError, match="Postgres rejects it"):
        await assert_models_match_migrations(probe.engine, _with_clause(probe.name, lambda t: text("status = 1")))


async def test_an_index_of_a_table_the_include_object_hook_refuses_is_not_compared(make_table: MakeTable) -> None:
    probe = await make_table("status = 'owner'")

    def refuse_the_table(obj: object, name: str | None, type_: str, reflected: bool, compare_to: object) -> bool:
        return not (type_ == "table" and name == probe.name)

    assert await _differences(probe.engine, _metadata(probe.name, "status = 'admin'"), include_object=refuse_the_table) == []
