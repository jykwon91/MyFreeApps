"""Does an app's test file run the anonymous-route walk? For the conformance test.

The walk needs the app's own ``app`` package and settings, so it runs in each
app's suite; the shared suite only reads that file. It counts when a ``test_*``
function asserts ``anonymous_route_problems(...) == []`` with the helper
imported from ``platform_shared.testing.anonymous_routes``.
"""
from __future__ import annotations

import ast

_HELPER = "anonymous_route_problems"
_HELPER_MODULE = "platform_shared.testing.anonymous_routes"


def _asserts_no_problems(node: ast.Assert) -> bool:
    test = node.test
    return (
        isinstance(test, ast.Compare)
        and isinstance(test.left, ast.Call)
        and isinstance(test.left.func, ast.Name)
        and test.left.func.id == _HELPER
        and len(test.ops) == 1
        and isinstance(test.ops[0], ast.Eq)
        and isinstance(test.comparators[0], ast.List)
        and not test.comparators[0].elts
    )


def runs_the_anonymous_route_walk(test_source: str) -> bool:
    tree = ast.parse(test_source)
    imported = any(
        isinstance(node, ast.ImportFrom)
        and node.module == _HELPER_MODULE
        and any(alias.name == _HELPER and alias.asname is None for alias in node.names)
        for node in tree.body
    )
    return imported and any(
        isinstance(function, ast.FunctionDef | ast.AsyncFunctionDef)
        and function.name.startswith("test_")
        and any(isinstance(node, ast.Assert) and _asserts_no_problems(node) for node in ast.walk(function))
        for function in tree.body
    )
