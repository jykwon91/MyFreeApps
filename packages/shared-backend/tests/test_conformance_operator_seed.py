"""Conformance: every single-user backend seeds its operator once per deployment, through the shared seed.

A backend whose settings read ``SEED_USER_EMAIL`` creates its operator at boot. Seeding whenever that
email has no account recreates, empty, an account the owner deleted in the app, so each one runs
``platform_shared.services.operator_seed_service.seed_operator_once``: it registers the shared
``OperatorSeed`` model, has a migration that creates its table, and offers ``seed-operator`` to
recreate the account on purpose.
"""
from __future__ import annotations

import ast
import re
from pathlib import Path

import pytest

from tests.conformance_support import _ALL_APPS, _REPO_ROOT

_SCAFFOLD = ("infra", "templates", "scaffold", "backend")
_BACKENDS = [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD]
_SINGLE_USER = [
    backend for backend in _BACKENDS
    if re.search(r"^\s+seed_user_email\s*:", (_REPO_ROOT.joinpath(*backend, "app", "core", "config.py")).read_text(encoding="utf-8"), re.M)
]
# Single-user backends still seeding by "email has no account", each moving onto the shared seed in
# its own pull request (each adds a migration and, for MyPizzaTracker, a manual deploy).
_NOT_YET_SHARED = {
    "mypizzatracker": "moves in its own PR with migration 0012",
    "mygamingassistant": "moves in its own PR with its own migration",
}
_CREATES_THE_TABLE = re.compile(r"create_table\(\s*[\"']operator_seed[\"']")


def _imports(path: Path) -> set[tuple[str, str]]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    return {
        (node.module, alias.name)
        for node in ast.walk(tree)
        if isinstance(node, ast.ImportFrom) and node.module
        for alias in node.names
    }


def _problems(backend: tuple[str, ...]) -> list[str]:
    root = _REPO_ROOT.joinpath(*backend)
    problems: list[str] = []
    if ("platform_shared.services.operator_seed_service", "seed_operator_once") not in _imports(
        root / "app" / "services" / "user" / "seed_user_service.py"
    ):
        problems.append("app/services/user/seed_user_service.py doesn't seed through seed_operator_once")
    if ("platform_shared.db.models.operator_seed", "OperatorSeed") not in _imports(root / "app" / "models" / "__init__.py"):
        problems.append("app/models/__init__.py doesn't register platform_shared's OperatorSeed")
    if ("platform_shared.cli.seed_operator_command", "run_seed_operator") not in _imports(root / "app" / "cli" / "__init__.py"):
        problems.append("app/cli/__init__.py has no seed-operator command (run_seed_operator)")
    migrations = (root / "alembic" / "versions").glob("*.py")
    if not any(_CREATES_THE_TABLE.search(path.read_text(encoding="utf-8")) for path in migrations):
        problems.append("no migration creates the operator_seed table")
    local_copies = [
        str(path.relative_to(root)) for path in (root / "app").rglob("*.py")
        if re.search(r"__tablename__\s*=\s*[\"']operator_seed[\"']", path.read_text(encoding="utf-8"))
    ]
    if local_copies:
        problems.append(f"declares its own operator_seed model: {local_copies}")
    return problems


def test_the_single_user_backends_are_found() -> None:
    found = {backend[1] for backend in _SINGLE_USER if backend[0] == "apps"}
    assert {"myquicklist", "mypizzatracker", "mygamingassistant"} <= found
    assert _SCAFFOLD in _SINGLE_USER


@pytest.mark.parametrize(
    "backend", [backend for backend in _SINGLE_USER if backend[1] not in _NOT_YET_SHARED], ids="/".join,
)
def test_the_operator_is_seeded_once_per_deployment_through_the_shared_seed(backend: tuple[str, ...]) -> None:
    assert _problems(backend) == []


@pytest.mark.parametrize("app", sorted(_NOT_YET_SHARED))
def test_an_app_waiting_to_move_is_still_waiting(app: str) -> None:
    """Drop the app from ``_NOT_YET_SHARED`` in the pull request that moves it."""
    assert _problems(("apps", app, "backend")), f"{app} seeds through the shared seed now: remove it from _NOT_YET_SHARED"
