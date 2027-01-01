"""Does an app's test file run the anonymous-route walk and probe? For the conformance test.

The walk and the probe need the app's own ``app`` package and settings, so they run in each
app's suite; the shared suite only reads that file. The walk counts when a ``test_*``
function asserts ``anonymous_route_problems(...) == []`` with the helper
imported from ``platform_shared.testing.anonymous_routes``; the probe when an ``async def test_*``
asserts ``await anonymous_route_probe_problems(...) == []``, the helper imported from
``platform_shared.testing.anonymous_route_probe``. Either way the test is not skipped:
a ``pytest.mark.skip``/``skipif``/``xfail`` decorator, a module ``pytestmark`` of those, or a
``pytest.skip(...)``/``pytest.importorskip(...)`` call in it (also through ``from pytest import mark`` or
``import pytest as pt``, and an annotated ``pytestmark``) all mean the walk would not run, and are refused.
"""
from __future__ import annotations

import ast

_NOT_RUNNING_MARKS = frozenset({"skip", "skipif", "xfail"})
_NOT_RUNNING_CALLS = frozenset({"pytest.skip", "pytest.importorskip"})


def pytest_names(tree: ast.Module) -> dict[str, str]:
    """Local name -> the pytest dotted name it stands for, from ``import pytest as pt`` / ``from pytest import mark``."""
    names: dict[str, str] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.update({alias.asname or alias.name: alias.name for alias in node.names if alias.name == "pytest"})
        elif isinstance(node, ast.ImportFrom) and node.module == "pytest" and node.level == 0:
            names.update({alias.asname or alias.name: f"pytest.{alias.name}" for alias in node.names})
    return names


def _dotted(node: ast.expr, names: dict[str, str]) -> str:
    """``pytest.mark.skip`` for the attribute chain (or a call of it), aliases resolved, else the empty string."""
    if isinstance(node, ast.Call):
        return _dotted(node.func, names)
    if isinstance(node, ast.Attribute):
        base = _dotted(node.value, names)
        return f"{base}.{node.attr}" if base else ""
    return names.get(node.id, "") if isinstance(node, ast.Name) else ""


def _keeps_it_from_running(node: ast.expr, names: dict[str, str]) -> bool:
    name = _dotted(node, names)
    return name in _NOT_RUNNING_CALLS or (
        name.startswith("pytest.mark.") and name.rpartition(".")[2] in _NOT_RUNNING_MARKS
    )


def _calls_a_skip(node: ast.AST, names: dict[str, str]) -> bool:
    return any(isinstance(part, ast.Call) and _dotted(part.func, names) in _NOT_RUNNING_CALLS for part in ast.walk(node))


def module_is_marked(tree: ast.Module, names: dict[str, str]) -> bool:
    """A module ``pytestmark`` (plain or annotated) holding a skip mark, or a module-level skip call."""
    for node in tree.body:
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef | ast.ClassDef):
            continue
        if isinstance(node, ast.Assign | ast.AnnAssign):
            targets = node.targets if isinstance(node, ast.Assign) else [node.target]
            if (
                node.value is not None
                and any(isinstance(target, ast.Name) and target.id == "pytestmark" for target in targets)
                and any(_keeps_it_from_running(part, names) for part in ast.walk(node.value) if isinstance(part, ast.expr))
            ):
                return True
        if _calls_a_skip(node, names):
            return True
    return False


def is_skipped(function: ast.FunctionDef | ast.AsyncFunctionDef, names: dict[str, str]) -> bool:
    return any(_keeps_it_from_running(decorator, names) for decorator in function.decorator_list) or _calls_a_skip(function, names)


def _asserts_no_problems(node: ast.Assert, helper: str, *, awaited: bool) -> bool:
    test = node.test
    left = test.left if isinstance(test, ast.Compare) else None
    if awaited:
        left = left.value if isinstance(left, ast.Await) else None
    return (
        isinstance(test, ast.Compare)
        and isinstance(left, ast.Call)
        and isinstance(left.func, ast.Name)
        and left.func.id == helper
        and len(test.ops) == 1
        and isinstance(test.ops[0], ast.Eq)
        and isinstance(test.comparators[0], ast.List)
        and not test.comparators[0].elts
    )


def _runs_a_helper(test_source: str, *, helper: str, module: str, awaited: bool) -> bool:
    tree = ast.parse(test_source)
    names = pytest_names(tree)
    imported = any(
        isinstance(node, ast.ImportFrom)
        and node.module == module
        and any(alias.name == helper and alias.asname is None for alias in node.names)
        for node in tree.body
    )
    function_types = ast.AsyncFunctionDef if awaited else (ast.FunctionDef | ast.AsyncFunctionDef)
    return imported and not module_is_marked(tree, names) and any(
        isinstance(function, function_types)
        and function.name.startswith("test_")
        and not is_skipped(function, names)
        and any(isinstance(node, ast.Assert) and _asserts_no_problems(node, helper, awaited=awaited) for node in ast.walk(function))
        for function in tree.body
    )


def runs_the_anonymous_route_walk(test_source: str) -> bool:
    return _runs_a_helper(
        test_source, helper="anonymous_route_problems", module="platform_shared.testing.anonymous_routes", awaited=False,
    )


def runs_the_anonymous_route_probe(test_source: str) -> bool:
    return _runs_a_helper(
        test_source,
        helper="anonymous_route_probe_problems",
        module="platform_shared.testing.anonymous_route_probe",
        awaited=True,
    )
