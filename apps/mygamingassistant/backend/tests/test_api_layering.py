"""Layering: route modules under ``app/api`` never touch the ORM.

Routes -> services -> repositories (CLAUDE.md, Architecture Rules). A route
module may import ``AsyncSession`` (the ``get_db`` dependency's type) but not
``sqlalchemy`` query primitives or domain models: slug lookups and queries live
in ``app/repositories``. Checked structurally so a new inline ``select(...)`` in
a route fails CI instead of waiting for a review.
"""
from __future__ import annotations

import ast
from pathlib import Path

import pytest

API_DIR = Path(__file__).resolve().parent.parent / "app" / "api"

# The only ORM-adjacent imports a route module may keep, as (module file, imported module).
ALLOWED = {
    # The operator account is the one ORM type a route reads, off ``current_active_user``.
    "app.models.user.user",
    # Liveness probe: ``SELECT 1`` against the engine, no domain data.
    "sqlalchemy:health.py",
    # Wires the shared client-error router to this app's table.
    "app.models.system.client_error_report:client_errors.py",
}


def _imported_modules(path: Path) -> list[str]:
    tree = ast.parse(path.read_text())
    modules: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            modules.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            modules.append(node.module)
    return modules


def _violations(path: Path) -> list[str]:
    found = []
    for module in _imported_modules(path):
        is_sqlalchemy = module == "sqlalchemy" or (
            module.startswith("sqlalchemy.") and module != "sqlalchemy.ext.asyncio"
        )
        is_model = module.startswith("app.models.")
        if not (is_sqlalchemy or is_model):
            continue
        key = "sqlalchemy" if is_sqlalchemy else module
        if module in ALLOWED or f"{key}:{path.name}" in ALLOWED:
            continue
        found.append(module)
    return found


@pytest.mark.parametrize(
    "path", sorted(API_DIR.glob("*.py")), ids=lambda p: p.name
)
def test_route_module_imports_no_orm(path: Path) -> None:
    assert _violations(path) == [], (
        f"app/api/{path.name} imports ORM primitives; move the query into app/repositories "
        "and call it from a service"
    )


def test_violation_scan_flags_an_inline_select(tmp_path: Path) -> None:
    sample = tmp_path / "bad_route.py"
    sample.write_text(
        "from sqlalchemy import select\n"
        "from app.models.game.game import Game\n"
        "from sqlalchemy.ext.asyncio import AsyncSession\n"
    )
    assert _violations(sample) == ["sqlalchemy", "app.models.game.game"]
