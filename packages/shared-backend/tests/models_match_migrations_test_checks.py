"""Does an app's test file compare its models with the migrated database? For the conformance test.

The comparison needs the app's own ``app`` package and database, so it runs in each app's suite; the shared
suite only reads that file. It counts when an ``async def test_*`` awaits ``assert_models_match_migrations``
(imported from ``platform_shared.testing.models_match_migrations`` and bound nowhere else in the file) and the
test is not skipped (see ``anonymous_route_walk_checks``).

It reads the file, so a deliberate effort still gets past it (``if False:``, ``try/except AssertionError: pass``,
``include_object=lambda *a: False``, an unrelated ``unittest.skip``); it catches the accidental and the lazy ones.
"""
from __future__ import annotations

import ast

from tests.anonymous_route_walk_checks import is_skipped, module_is_marked, pytest_names

_COMPARISON = "assert_models_match_migrations"
_COMPARISON_MODULE = "platform_shared.testing.models_match_migrations"


def _real_imports(tree: ast.Module) -> int:
    return sum(
        node.module == _COMPARISON_MODULE and alias.name == _COMPARISON and alias.asname is None
        for node in tree.body
        if isinstance(node, ast.ImportFrom)
        for alias in node.names
    )


def _bindings(tree: ast.Module) -> int:
    """Every place the file binds the helper's name: imports, defs, classes, assignments, loop and walrus targets."""
    count = 0
    for node in ast.walk(tree):
        if isinstance(node, ast.Import | ast.ImportFrom):
            count += sum((alias.asname or alias.name.split(".")[0]) == _COMPARISON for alias in node.names)
        elif isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef):
            count += node.name == _COMPARISON
        elif isinstance(node, ast.Name) and isinstance(node.ctx, ast.Store):
            count += node.id == _COMPARISON
    return count


def _awaits_the_comparison(function: ast.AsyncFunctionDef) -> bool:
    return any(
        isinstance(node, ast.Await)
        and isinstance(node.value, ast.Call)
        and isinstance(node.value.func, ast.Name)
        and node.value.func.id == _COMPARISON
        for node in ast.walk(function)
    )


def compares_models_with_migrations(test_source: str) -> bool:
    tree = ast.parse(test_source)
    names = pytest_names(tree)
    return (
        _real_imports(tree) == 1
        and _bindings(tree) == 1
        and not module_is_marked(tree, names)
        and any(
            isinstance(function, ast.AsyncFunctionDef)
            and function.name.startswith("test_")
            and not is_skipped(function, names)
            and _awaits_the_comparison(function)
            for function in tree.body
        )
    )
