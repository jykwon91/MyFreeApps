"""Load an alembic revision file, or a frozen copy it uses, as a module (they aren't importable by name)."""
from __future__ import annotations

import importlib.util
from pathlib import Path
from types import ModuleType

_ALEMBIC = Path(__file__).parent.parent / "alembic"


def load_revision(file_stem: str) -> ModuleType:
    return _load(_ALEMBIC / "versions" / f"{file_stem}.py")


def load_frozen(file_stem: str) -> ModuleType:
    return _load(_ALEMBIC / "frozen" / f"{file_stem}.py")


def _load(path: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(path.stem, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
