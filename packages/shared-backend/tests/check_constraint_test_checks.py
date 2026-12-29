"""Does an app's test file compare its model CHECKs with the migrated database? For the conformance test.

The comparison needs the app's own ``app`` package and database, so it runs in each app's suite; the shared
suite only reads that file. It counts when a ``test_*`` function calls
``assert_checks_match_database(..., migrated_database_url(...))`` with both helpers imported from
``platform_shared.testing``, and the test is not skipped (see ``anonymous_route_walk_checks``).
"""
from __future__ import annotations

import ast

from tests.anonymous_route_walk_checks import is_skipped, module_is_marked, pytest_names

_COMPARISON = "assert_checks_match_database"
_COMPARISON_MODULE = "platform_shared.testing.check_constraint_drift"
_URL = "migrated_database_url"
_URL_MODULE = "platform_shared.testing.migrated_database"


def _imports(tree: ast.Module, module: str, name: str) -> bool:
    return any(
        isinstance(node, ast.ImportFrom)
        and node.module == module
        and any(alias.name == name and alias.asname is None for alias in node.names)
        for node in tree.body
    )


def _called(node: ast.AST, name: str) -> bool:
    return isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == name


def _compares_against_the_migrated_url(function: ast.FunctionDef | ast.AsyncFunctionDef) -> bool:
    return any(
        _called(call, _COMPARISON) and any(_called(inner, _URL) for inner in ast.walk(call))
        for call in ast.walk(function)
    )


def checks_the_migrated_database(test_source: str) -> bool:
    tree = ast.parse(test_source)
    names = pytest_names(tree)
    return (
        _imports(tree, _COMPARISON_MODULE, _COMPARISON)
        and _imports(tree, _URL_MODULE, _URL)
        and not module_is_marked(tree, names)
        and any(
            isinstance(function, ast.FunctionDef | ast.AsyncFunctionDef)
            and function.name.startswith("test_")
            and not is_skipped(function, names)
            and _compares_against_the_migrated_url(function)
            for function in tree.body
        )
    )
