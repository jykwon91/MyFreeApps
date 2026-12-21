"""Layering: route modules under ``app/api`` never touch the ORM.

Routes -> services -> repositories (CLAUDE.md, Architecture Rules). A route
module may import ``AsyncSession`` (the ``get_db`` dependency's type) but not
``sqlalchemy`` query primitives or domain models: slug lookups and queries live
in ``app/repositories``. Checked structurally so a new inline ``select(...)`` in
a route fails CI instead of waiting for a review.

Every way of reaching the ORM is covered: ``import x``, ``from x import y``,
``from app import models``, relative imports (resolved against the module's
package) and ``importlib.import_module("...")`` / ``__import__("...")`` with a
string literal.
"""
from __future__ import annotations

import ast
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parent.parent
API_DIR = BACKEND_DIR / "app" / "api"

# Modules any route module may import, whatever the file.
ALLOWED_MODULES = {
    # The operator account is the one ORM type a route reads, off ``current_active_user``.
    "app.models.user.user",
    # The ``get_db`` dependency's type.
    "sqlalchemy.ext.asyncio",
}

# Modules a single route file may import, as "<file>:<module>".
ALLOWED_PER_FILE = {
    # Liveness probe: ``SELECT 1`` against the engine, no domain data.
    "health.py:sqlalchemy",
    # Wires the shared client-error router to this app's table.
    "client_errors.py:app.models.system.client_error_report",
}


def _is_orm_module(module: str) -> bool:
    return any(
        module == root or module.startswith(f"{root}.")
        for root in ("sqlalchemy", "app.models")
    )


def _resolve_from(node: ast.ImportFrom, path: Path, base: Path) -> str:
    """Absolute dotted module of a ``from`` import, resolving relative levels."""
    if node.level == 0:
        return node.module or ""
    package = list(path.relative_to(base).with_suffix("").parts[:-1])
    package = package[: len(package) - (node.level - 1)] if node.level > 1 else package
    return ".".join([*package, *([node.module] if node.module else [])])


def _imported_modules(path: Path, base: Path = BACKEND_DIR) -> list[str]:
    modules: list[str] = []
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import):
            modules.extend(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            resolved = _resolve_from(node, path, base)
            modules.append(resolved)
            # ``from app import models`` / ``from .. import models`` import a submodule by name.
            modules.extend(f"{resolved}.{alias.name}" for alias in node.names)
        elif isinstance(node, ast.Call) and _is_dynamic_import(node):
            arg = node.args[0]
            if isinstance(arg, ast.Constant) and isinstance(arg.value, str):
                modules.append(arg.value)
    return modules


def _is_dynamic_import(call: ast.Call) -> bool:
    func = call.func
    name = func.attr if isinstance(func, ast.Attribute) else getattr(func, "id", "")
    return name in {"import_module", "__import__"} and bool(call.args)


def _is_allowed(module: str, file_name: str) -> bool:
    """True for an allowed module, or a name imported from one (``...user.user.User``)."""
    allowed = ALLOWED_MODULES | {
        entry.split(":", 1)[1]
        for entry in ALLOWED_PER_FILE
        if entry.startswith(f"{file_name}:")
    }
    return any(module == ok or module.startswith(f"{ok}.") for ok in allowed)


def _violations(path: Path, base: Path = BACKEND_DIR) -> list[str]:
    found = [
        module
        for module in _imported_modules(path, base)
        if _is_orm_module(module) and not _is_allowed(module, path.name)
    ]
    return list(dict.fromkeys(found))


@pytest.mark.parametrize("path", sorted(API_DIR.glob("*.py")), ids=lambda p: p.name)
def test_route_module_imports_no_orm(path: Path) -> None:
    assert _violations(path) == [], (
        f"app/api/{path.name} imports ORM primitives; move the query into app/repositories "
        "and call it from a service"
    )


@pytest.mark.parametrize(
    ("source", "flagged"),
    [
        ("from sqlalchemy import select\n", "sqlalchemy"),
        ("import sqlalchemy\n", "sqlalchemy"),
        ("import sqlalchemy.orm as orm\n", "sqlalchemy.orm"),
        ("from sqlalchemy.orm import selectinload\n", "sqlalchemy.orm"),
        ("from app.models.game.game import Game\n", "app.models.game.game"),
        ("from app.models import Game\n", "app.models"),
        ("import app.models\n", "app.models"),
        ("import app.models.game.game\n", "app.models.game.game"),
        ("from app import models\n", "app.models"),
        ("from .. import models\n", "app.models"),
        ("from ..models import Game\n", "app.models"),
        ("from ..models.game.game import Game\n", "app.models.game.game"),
        ("import importlib\nimportlib.import_module('sqlalchemy')\n", "sqlalchemy"),
        ("import importlib\nimportlib.import_module('app.models.game.game')\n", "app.models.game.game"),
        ("__import__('app.models')\n", "app.models"),
    ],
)
def test_violation_scan_flags_every_way_of_reaching_the_orm(
    tmp_path: Path, source: str, flagged: str
) -> None:
    route = tmp_path / "app" / "api" / "bad_route.py"
    route.parent.mkdir(parents=True)
    route.write_text(source)
    assert flagged in _violations(route, tmp_path)


def test_violation_scan_ignores_a_sibling_module_named_models(tmp_path: Path) -> None:
    route = tmp_path / "app" / "api" / "ok_route.py"
    route.parent.mkdir(parents=True)
    route.write_text("from . import models\n")
    assert _violations(route, tmp_path) == []


def test_violation_scan_allows_the_session_type_and_the_user_model(tmp_path: Path) -> None:
    route = tmp_path / "app" / "api" / "ok_route.py"
    route.parent.mkdir(parents=True)
    route.write_text(
        "from sqlalchemy.ext.asyncio import AsyncSession\n"
        "from app.models.user.user import User\n"
    )
    assert _violations(route, tmp_path) == []
