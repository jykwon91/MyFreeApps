"""The multi-user apps' auth shells must stay the same code.

MyRecipes and MyLanguageTutor were converted from the single-user scaffold to multi-user by hand, copying the
auth wiring. Nothing generates that shape yet, so this test is what stops the copies drifting: each file below
must parse to the same tree in every multi-user app, once docstrings, comments and the app's own name are
ignored. A deliberate difference is listed in ``_APP_SPECIFIC_SOURCE`` with its reason; anything else means a fix
made in one app and not the other.
"""
from __future__ import annotations

import ast
import re
from pathlib import Path

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]

# Scaffolded single-user apps (MyGamingAssistant, MyPizzaTracker) are deliberately not here.
_MULTI_USER_APPS: dict[str, str] = {"mylanguagetutor": "MyLanguageTutor", "myrecipes": "MyRecipes"}

_AUTH_SHELL_FILES = (
    "app/core/auth.py",
    "app/models/user/user.py",
    "app/api/account.py",
    "app/api/admin.py",
    "app/api/client_errors.py",
    "app/api/health.py",
    "app/api/mobile_auth.py",
    "app/api/totp.py",
)

# Source rewrites applied before comparing, by file: what one app adds on top of the shared shell.
_APP_SPECIFIC_SOURCE: dict[str, tuple[tuple[str, str], ...]] = {
    # MyLanguageTutor deletes its conversations with the account; MyRecipes has nothing extra to delete.
    "app/api/account.py": (
        ("account_deletion_service, account_service", "account_service"),
        ("        prepare_deletion=account_deletion_service.prepare_deletion,\n", ""),
    ),
}


def _tree(app: str, display_name: str, relative_path: str) -> str:
    path = _REPO_ROOT / "apps" / app / "backend" / relative_path
    source = path.read_text()
    for old, new in _APP_SPECIFIC_SOURCE.get(relative_path, ()):
        source = source.replace(old, new)
    module = ast.parse(source)
    for node in ast.walk(module):
        if isinstance(node, (ast.Module, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            body = node.body
            if body and isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant) and isinstance(body[0].value.value, str):
                node.body = body[1:] or [ast.Pass()]
    dumped = ast.dump(module)
    return re.sub(f"{display_name}|{app}", "APP", dumped)


@pytest.mark.parametrize("relative_path", _AUTH_SHELL_FILES)
def test_multi_user_apps_share_the_auth_shell_file(relative_path: str) -> None:
    trees = {app: _tree(app, name, relative_path) for app, name in _MULTI_USER_APPS.items()}
    first_app, *others = trees
    for app in others:
        assert trees[app] == trees[first_app], (
            f"apps/{app}/backend/{relative_path} no longer matches apps/{first_app}'s once the app name is "
            f"ignored. Make the same change in both, or list a deliberate difference in _APP_SPECIFIC_SOURCE."
        )
