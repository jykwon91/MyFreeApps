"""Find the limiters an app's tests check are ``ClientNetworkLimiter``s, for the conformance test.

The isinstance check runs in each app's own suite, where the app's settings
and dependencies exist: the shared suite can't import every app's ``app``
package. This reads that test file and returns each limiter passed to
``assert_client_network_limiters`` inside a ``test_*`` function, as
``(module, name)`` resolved through the file's imports.
"""
from __future__ import annotations

import ast

_HELPER = "assert_client_network_limiters"
_HELPER_MODULE = "platform_shared.testing.client_network_assertions"


def _imported(module: ast.Module) -> dict[str, tuple[str, str]]:
    """Each imported name -> (the module it came from, its name there)."""
    return {
        alias.asname or alias.name: (node.module or "", alias.name)
        for node in ast.walk(module)
        if isinstance(node, ast.ImportFrom)
        for alias in node.names
    }


def _origin(node: ast.AST, imported: dict[str, tuple[str, str]]) -> tuple[str, str] | None:
    if isinstance(node, ast.Name):
        return imported.get(node.id)
    if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id in imported:
        package, module_name = imported[node.value.id]
        return f"{package}.{module_name}", node.attr
    return None


def checked_two_tier_limiters(test_source: str) -> set[tuple[str, str]]:
    tree = ast.parse(test_source)
    imported = _imported(tree)
    if imported.get(_HELPER) != (_HELPER_MODULE, _HELPER):
        return set()
    checked: set[tuple[str, str]] = set()
    tests = (
        node
        for node in ast.walk(tree)
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name.startswith("test_")
    )
    for test in tests:
        for call in ast.walk(test):
            if not (isinstance(call, ast.Call) and isinstance(call.func, ast.Name) and call.func.id == _HELPER):
                continue
            for limiters in call.args:
                if isinstance(limiters, ast.Dict):
                    origins = (_origin(value, imported) for value in limiters.values)
                    checked.update(origin for origin in origins if origin is not None)
    return checked
