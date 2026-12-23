"""Load an alembic revision file as a module (revision files aren't importable by name)."""
from __future__ import annotations

import importlib.util
from pathlib import Path
from types import ModuleType

_VERSIONS = Path(__file__).parent.parent / "alembic" / "versions"


def load_revision(file_stem: str) -> ModuleType:
    spec = importlib.util.spec_from_file_location(file_stem, _VERSIONS / f"{file_stem}.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
