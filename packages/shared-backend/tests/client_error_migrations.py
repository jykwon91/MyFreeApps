"""An app's ``client_error_reports`` indexes, as its migrations leave them and as its own model declares them.

The conformance tests compare the two, so an index added to the shared mixin (or
to an app's model) can't ship without a migration in every app, and a migration
can't drift from the model's columns or partial predicate.
"""
from __future__ import annotations

import ast
import importlib.util
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from graphlib import TopologicalSorter
from pathlib import Path
from types import ModuleType

from sqlalchemy import Table
from sqlalchemy.orm import DeclarativeBase

from tests.migrated_index import MigratedIndex

_APP_MODEL = ("app", "models", "system", "client_error_report.py")
_INDEX_OPS = {"create_index", "drop_index"}


def app_report_table(backend: Path) -> Table:
    """The app's own ``ClientErrorReport`` table: its model file, loaded with a fresh ``Base`` for ``app.db.base``.

    Each app's backend is the ``app`` package, so they can't all be imported into one process.
    """
    path = backend.joinpath(*_APP_MODEL)
    spec = importlib.util.spec_from_file_location(f"_client_error_report_{backend.parent.name}", path)
    assert spec is not None and spec.loader is not None, path
    module = importlib.util.module_from_spec(spec)
    with _stub_app_base():
        spec.loader.exec_module(module)
    table = module.ClientErrorReport.__table__
    assert isinstance(table, Table)
    return table


def migrated_indexes(versions: Path, table: str) -> dict[str, MigratedIndex]:
    """The indexes on ``table`` once every migration's ``upgrade()`` has run in revision order.

    Reads ``op.create_index`` and ``op.drop_index`` from the source without importing it.
    """
    upgrades: dict[str, ast.FunctionDef] = {}
    parents: dict[str, tuple[str, ...]] = {}
    mentions_table: set[str] = set()
    for path in sorted(versions.glob("*.py")):
        source = path.read_text(encoding="utf-8")
        module = ast.parse(source, filename=str(path))
        revision = _assigned(module, "revision")
        if revision is None:
            continue
        assert isinstance(revision, str), path
        down = _assigned(module, "down_revision")
        if down is None:
            parents[revision] = ()
        elif isinstance(down, str):
            parents[revision] = (down,)
        else:
            assert isinstance(down, tuple) and all(isinstance(d, str) for d in down), path
            parents[revision] = down
        upgrades[revision] = next(
            node for node in module.body if isinstance(node, ast.FunctionDef) and node.name == "upgrade"
        )
        if table in source:
            mentions_table.add(revision)

    indexes: dict[str, MigratedIndex] = {}
    for revision in TopologicalSorter(parents).static_order():
        for op_name, call in _index_ops(upgrades[revision]):
            target = _keyword(call, "table_name") or (call.args[1] if len(call.args) > 1 else None)
            if not isinstance(target, ast.Constant):
                # Another table named by a variable, or a drop_index with no table; only checked where it could be ours.
                assert revision not in mentions_table, f"{revision}: name the table literally: {ast.unparse(call)}"
                continue
            if target.value != table:
                continue
            name = _argument(call, 0, "index_name")
            assert isinstance(name, str), ast.unparse(call)
            if op_name == "create_index":
                columns = _argument(call, 2, "columns")
                assert isinstance(columns, list) and all(isinstance(c, str) for c in columns), ast.unparse(call)
                where = _keyword(call, "postgresql_where")
                indexes[name] = MigratedIndex(
                    columns=tuple(columns),
                    postgresql_where=None if where is None else _sa_text(where),
                    unique=bool(_literal(_keyword(call, "unique"))),
                )
            else:
                assert name in indexes, f"{revision} drops {name}, which no earlier migration created"
                del indexes[name]
    return indexes


@contextmanager
def _stub_app_base() -> Iterator[None]:
    class Base(DeclarativeBase):
        pass

    stubs = {name: ModuleType(name) for name in ("app", "app.db", "app.db.base")}
    setattr(stubs["app.db.base"], "Base", Base)
    saved = {name: sys.modules.get(name) for name in stubs}
    sys.modules.update(stubs)
    try:
        yield
    finally:
        for name, previous in saved.items():
            if previous is None:
                sys.modules.pop(name, None)
            else:
                sys.modules[name] = previous


def _assigned(module: ast.Module, name: str) -> object:
    for node in module.body:
        if isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.target.id == name:
            return _literal(node.value)
        if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == name for t in node.targets):
            return _literal(node.value)
    return None


def _index_ops(function: ast.FunctionDef) -> list[tuple[str, ast.Call]]:
    """``op.create_index`` / ``op.drop_index`` calls in source order. Raw index SQL on the table would be missed, so it fails."""
    calls: list[tuple[str, ast.Call]] = []
    for node in ast.walk(function):
        if not isinstance(node, ast.Call) or not isinstance(node.func, ast.Attribute):
            continue
        if isinstance(node.func.value, ast.Name) and node.func.value.id == "op":
            if node.func.attr in _INDEX_OPS:
                calls.append((node.func.attr, node))
            elif node.func.attr == "execute":
                sql = ast.unparse(node).upper()
                assert not ("INDEX" in sql and "CLIENT_ERROR_REPORTS" in sql), f"raw index SQL: {ast.unparse(node)}"
    return sorted(calls, key=lambda op: (op[1].lineno, op[1].col_offset))


def _argument(call: ast.Call, position: int, keyword: str) -> object:
    value = _keyword(call, keyword)
    if value is None and len(call.args) > position:
        value = call.args[position]
    return None if value is None else _literal(value)


def _keyword(call: ast.Call, name: str) -> ast.expr | None:
    return next((kw.value for kw in call.keywords if kw.arg == name), None)


def _literal(node: ast.expr | None) -> object:
    return None if node is None else ast.literal_eval(node)


def _sa_text(node: ast.expr) -> str:
    """The SQL in ``sa.text("...")``."""
    assert (
        isinstance(node, ast.Call)
        and isinstance(node.func, ast.Attribute)
        and node.func.attr == "text"
        and len(node.args) == 1
    ), ast.unparse(node)
    sql = _literal(node.args[0])
    assert isinstance(sql, str)
    return sql
