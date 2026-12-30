"""A probe's throwaway TEMP table must not be confused with, or shadow, anything else on the connection.

Each case is a real Postgres comparison that reports a matching condition as ``rejected`` when the probe's
name collides: a TEMP table of the model table's name already on the connection (``LIKE`` would copy the TEMP
one and ``CREATE TEMP TABLE`` would fail), a model table named like a built-in type (``text``) whose condition
casts to it (the probe's row type would shadow the built-in), and a hand-written condition that qualifies its
column with the schema.
"""
from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass

import pytest
from sqlalchemy import CheckConstraint, Column, Index, Integer, MetaData, String, Table, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

from platform_shared.testing.check_constraint_drift import find_check_drift, model_check_texts
from platform_shared.testing.index_predicate_drift import index_predicate_findings
from platform_shared.testing.migrated_database import migrated_database_url
from tests.postgres_test_url import POSTGRES_URL_ENV

_NAME = "collision_probe"


def _metadata(table: str, condition: str, *, kind: str) -> MetaData:
    metadata = MetaData()
    declared = Table(table, metadata, Column("id", Integer, primary_key=True), Column("status", String(20)))
    if kind == "index":
        Index(_NAME, declared.c.status, postgresql_where=text(condition))
    else:
        declared.append_constraint(CheckConstraint(text(condition), name=_NAME))
    return metadata


def _differences(kind: str, connection: Connection, metadata: MetaData) -> list[object]:
    if kind == "index":
        return list(index_predicate_findings(connection, metadata))
    return list(find_check_drift(model_check_texts(metadata), connection))


def _ddl(kind: str, table: str, condition: str) -> str:
    if kind == "index":
        return f'CREATE INDEX {_NAME} ON "{table}" (status) WHERE {condition}'
    return f'ALTER TABLE "{table}" ADD CONSTRAINT {_NAME} CHECK ({condition})'


@dataclass(frozen=True)
class Scenario:
    table: str
    condition: str
    temp_copy: bool = False
    # What the database has when it differs from the model's ``condition``.
    database_condition: str | None = None


def _filled(condition: str, schema: str, table: str) -> str:
    return condition.replace("{schema}", schema).replace("{table}", table)


async def _compare(engine: AsyncEngine, kind: str, scenario: Scenario) -> list[object]:
    async with engine.begin() as connection:
        await connection.exec_driver_sql(f'DROP TABLE IF EXISTS "{scenario.table}"')
        await connection.exec_driver_sql(f'CREATE TABLE "{scenario.table}" (id integer PRIMARY KEY, status varchar(20), "it\'s" integer)')
    try:
        async with engine.begin() as connection:
            schema = (await connection.exec_driver_sql("SELECT current_schema()")).scalar_one()
            condition = _filled(scenario.condition, schema, scenario.table)
            stored = _filled(scenario.database_condition or scenario.condition, schema, scenario.table)
            await connection.exec_driver_sql(_ddl(kind, scenario.table, stored))
        async with engine.connect() as connection:
            if scenario.temp_copy:
                await connection.exec_driver_sql(f'CREATE TEMP TABLE "{scenario.table}" (id integer, unrelated text)')
            metadata = _metadata(scenario.table, condition, kind=kind)
            return await connection.run_sync(lambda sync: _differences(kind, sync, metadata))
    finally:
        async with engine.begin() as connection:
            await connection.exec_driver_sql(f'DROP TABLE IF EXISTS "{scenario.table}"')


@pytest.fixture
async def engine() -> AsyncIterator[AsyncEngine]:
    created = create_async_engine(migrated_database_url(POSTGRES_URL_ENV))
    yield created
    await created.dispose()


def _own(findings: list[object], scenario: Scenario) -> list[object]:
    return [finding for finding in findings if getattr(finding, "table", None) == scenario.table]


@pytest.mark.parametrize("kind", ["index", "check"])
async def test_a_temp_table_of_the_models_name_on_the_connection_is_neither_copied_nor_a_failure(engine: AsyncEngine, kind: str) -> None:
    scenario = Scenario(f"MixedCase_{uuid.uuid4().hex[:8]}", "status IS NOT NULL", temp_copy=True)
    assert _own(await _compare(engine, kind, scenario), scenario) == []


@pytest.mark.parametrize("kind", ["index", "check"])
async def test_a_model_table_named_like_a_builtin_type_can_cast_to_it(engine: AsyncEngine, kind: str) -> None:
    scenario = Scenario("text", "status::text <> 'x'")
    assert _own(await _compare(engine, kind, scenario), scenario) == []


@pytest.mark.parametrize("kind", ["index", "check"])
async def test_a_condition_qualifying_its_column_with_the_schema_is_compared(engine: AsyncEngine, kind: str) -> None:
    table = f"qualified_{uuid.uuid4().hex[:8]}"
    scenario = Scenario(table, f"{{schema}}.{table}.status IS NOT NULL")
    assert _own(await _compare(engine, kind, scenario), scenario) == []


_LITERALS_NAMING_THE_TABLE = {
    "plain": "status <> '{schema}.{table}.x'",
    "escape-string": "status <> E'{schema}.{table}.\\n'",
    "not-like": "status NOT LIKE '{schema}.{table}.%'",
    "quoted-identifiers-inside": "status <> '\"{schema}\".\"{table}\".x'",
    "dollar-quoted": "status <> $$ {schema}.{table}.x$$",
    "doubled-quote": "status <> 'it''s {schema}.{table}.x'",
    "escape-string-with-escaped-quote": "status <> E'it\\'s {schema}.{table}.x'",
}


@pytest.mark.parametrize("condition", list(_LITERALS_NAMING_THE_TABLE.values()), ids=list(_LITERALS_NAMING_THE_TABLE))
@pytest.mark.parametrize("kind", ["index", "check"])
async def test_a_value_reading_like_a_qualified_column_is_not_rewritten(engine: AsyncEngine, kind: str, condition: str) -> None:
    scenario = Scenario(f"literal_{uuid.uuid4().hex[:8]}", condition)
    assert _own(await _compare(engine, kind, scenario), scenario) == []


@pytest.mark.parametrize("kind", ["index", "check"])
async def test_a_quote_inside_a_quoted_identifier_does_not_open_a_string(engine: AsyncEngine, kind: str) -> None:
    scenario = Scenario(
        f"literal_{uuid.uuid4().hex[:8]}", "\"it's\" = 1 AND {schema}.{table}.status IS NOT NULL AND status <> 'a'",
    )
    assert _own(await _compare(engine, kind, scenario), scenario) == []


@pytest.mark.parametrize("kind", ["index", "check"])
async def test_a_value_changed_to_read_like_a_qualified_column_is_found(engine: AsyncEngine, kind: str) -> None:
    scenario = Scenario(
        f"literal_{uuid.uuid4().hex[:8]}", "status <> '{schema}.{table}.x'", database_condition="status <> '{table}.x'",
    )
    assert len(_own(await _compare(engine, kind, scenario), scenario)) == 1


@pytest.mark.parametrize("kind", ["index", "check"])
async def test_a_changed_condition_is_still_found_despite_a_temp_table_of_the_same_name(engine: AsyncEngine, kind: str) -> None:
    table = f"MixedCase_{uuid.uuid4().hex[:8]}"
    async with engine.begin() as connection:
        await connection.exec_driver_sql(f'CREATE TABLE "{table}" (id integer PRIMARY KEY, status varchar(20))')
        await connection.exec_driver_sql(_ddl(kind, table, "status IS NOT NULL"))
    try:
        async with engine.connect() as connection:
            await connection.exec_driver_sql(f'CREATE TEMP TABLE "{table}" (id integer, unrelated text)')
            metadata = _metadata(table, "status IS NULL", kind=kind)
            found = await connection.run_sync(lambda sync: _differences(kind, sync, metadata))
    finally:
        async with engine.begin() as connection:
            await connection.exec_driver_sql(f'DROP TABLE "{table}"')
    assert len(found) == 1
    assert getattr(found[0], "rejected", False) is False


@pytest.mark.parametrize("kind", ["index", "check"])
async def test_the_connection_is_left_as_it_was_found(engine: AsyncEngine, kind: str) -> None:
    table = f"MixedCase_{uuid.uuid4().hex[:8]}"
    async with engine.begin() as connection:
        await connection.exec_driver_sql(f'CREATE TABLE "{table}" (id integer PRIMARY KEY, status varchar(20))')
        await connection.exec_driver_sql(_ddl(kind, table, "status IS NOT NULL"))
    try:
        async with engine.connect() as connection:
            await connection.exec_driver_sql(f'CREATE TEMP TABLE "{table}" (id integer, unrelated text)')
            path = (await connection.exec_driver_sql("SHOW search_path")).scalar_one()
            metadata = _metadata(table, "status IS NOT NULL", kind=kind)
            await connection.run_sync(lambda sync: _differences(kind, sync, metadata))
            assert (await connection.exec_driver_sql("SHOW search_path")).scalar_one() == path
            temp_columns = (await connection.exec_driver_sql(f'SELECT * FROM pg_temp."{table}"')).keys()
            assert list(temp_columns) == ["id", "unrelated"]
            assert (await connection.exec_driver_sql("SELECT to_regclass('pg_temp.__probe_displaced_relation')")).scalar_one() is None
    finally:
        async with engine.begin() as connection:
            await connection.exec_driver_sql(f'DROP TABLE "{table}"')

