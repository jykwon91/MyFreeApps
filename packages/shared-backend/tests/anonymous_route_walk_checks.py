"""Does an app's test file run the anonymous-route walk? For the conformance test.

The walk needs the app's own ``app`` package and settings, so it runs in each
app's suite; the shared suite only reads that file. It counts when a ``test_*``
function asserts ``anonymous_route_problems(...) == []`` with the helper
imported from ``platform_shared.testing.anonymous_routes``, and the test is not skipped:
a ``pytest.mark.skip``/``skipif``/``xfail`` decorator, a module ``pytestmark`` of those, or a
``pytest.skip(...)`` call in it all mean the walk would not run, and are refused.
"""
from __future__ import annotations

import ast

_HELPER = "anonymous_route_problems"
_HELPER_MODULE = "platform_shared.testing.anonymous_routes"
_NOT_RUNNING_MARKS = frozenset({"skip", "skipif", "xfail"})


def _dotted(node: ast.expr) -> str:
    """``pytest.mark.skip`` for the attribute chain (or a call of it), else the empty string."""
    if isinstance(node, ast.Call):
        return _dotted(node.func)
    if isinstance(node, ast.Attribute):
        return f"{_dotted(node.value)}.{node.attr}"
    return node.id if isinstance(node, ast.Name) else ""


def _keeps_it_from_running(node: ast.expr) -> bool:
    name = _dotted(node)
    return name.rpartition(".")[2] in _NOT_RUNNING_MARKS and (".mark." in name or name == "pytest.skip")


def _module_is_marked(tree: ast.Module) -> bool:
    return any(
        isinstance(node, ast.Assign)
        and any(isinstance(target, ast.Name) and target.id == "pytestmark" for target in node.targets)
        and any(_keeps_it_from_running(part) for part in ast.walk(node.value) if isinstance(part, ast.expr))
        for node in tree.body
    )


def _is_skipped(function: ast.FunctionDef | ast.AsyncFunctionDef) -> bool:
    return any(_keeps_it_from_running(decorator) for decorator in function.decorator_list) or any(
        isinstance(node, ast.Call) and _dotted(node.func) == "pytest.skip" for node in ast.walk(function)
    )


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
    return imported and not _module_is_marked(tree) and any(
        isinstance(function, ast.FunctionDef | ast.AsyncFunctionDef)
        and function.name.startswith("test_")
        and not _is_skipped(function)
        and any(isinstance(node, ast.Assert) and _asserts_no_problems(node) for node in ast.walk(function))
        for function in tree.body
    )
