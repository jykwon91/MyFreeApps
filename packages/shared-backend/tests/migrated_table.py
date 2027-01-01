"""A table as an app's Alembic migrations create it, rebuilt by running their ``upgrade()``.

Each migration that names the table is loaded on its own and run against a recorder in place of ``alembic.op``, so
nothing touches a database. The conformance tests compare the result with the model's table,
so a model change can't ship without the migration that provisions it.
"""
from __future__ import annotations

import importlib.util
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch
from typing import Any

from sqlalchemy import MetaData, Table


class _OpRecorder:
    """Stands in for ``alembic.op``: remembers ``create_table`` calls and ignores everything else."""

    def __init__(self) -> None:
        self.tables: dict[str, Table] = {}

    def create_table(self, name: str, *columns: Any, **kwargs: Any) -> None:
        self.tables[name] = Table(name, MetaData(), *columns)

    def __getattr__(self, _name: str) -> Any:
        return lambda *args, **kwargs: None


def migrated_table(backend: Path, table_name: str) -> Table | None:
    """The first ``create_table(table_name)`` any of the app's migrations makes, or None."""
    for path in sorted((backend / "alembic" / "versions").glob("*.py")):
        if table_name not in path.read_text(encoding="utf-8"):
            continue
        spec = importlib.util.spec_from_file_location(f"_migration_{backend.parent.name}_{path.stem}", path)
        assert spec is not None and spec.loader is not None, path
        module = importlib.util.module_from_spec(spec)
        recorder = _OpRecorder()
        # Alembic isn't a dependency of this package: the migration only needs ``op`` from it.
        with patch.dict(sys.modules, {"alembic": MagicMock(op=recorder)}):
            spec.loader.exec_module(module)
        module.upgrade()
        if table_name in recorder.tables:
            return recorder.tables[table_name]
    return None
