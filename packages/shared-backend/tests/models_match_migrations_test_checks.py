"""Does an app's test file compare its models with the migrated database? For the conformance test.

The comparison needs the app's own ``app`` package and database, so it runs in each app's suite; the shared
suite only reads that file. It counts when a ``test_*`` function calls ``assert_models_match_migrations``
(imported from ``platform_shared.testing.models_match_migrations``) and the test is not skipped (see
``anonymous_route_walk_checks``).
"""
from __future__ import annotations

import ast

from tests.anonymous_route_walk_checks import is_skipped, module_is_marked, pytest_names

_COMPARISON = "assert_models_match_migrations"
_COMPARISON_MODULE = "platform_shared.testing.models_match_migrations"


def _imported(tree: ast.Module) -> bool:
    return any(
        isinstance(node, ast.ImportFrom)
        and node.module == _COMPARISON_MODULE
        and any(alias.name == _COMPARISON and alias.asname is None for alias in node.names)
        for node in tree.body
    )


def _calls_the_comparison(function: ast.FunctionDef | ast.AsyncFunctionDef) -> bool:
    return any(
        isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == _COMPARISON
        for node in ast.walk(function)
    )


def compares_models_with_migrations(test_source: str) -> bool:
    tree = ast.parse(test_source)
    names = pytest_names(tree)
    return (
        _imported(tree)
        and not module_is_marked(tree, names)
        and any(
            isinstance(function, ast.FunctionDef | ast.AsyncFunctionDef)
            and function.name.startswith("test_")
            and not is_skipped(function, names)
            and _calls_the_comparison(function)
            for function in tree.body
        )
    )
