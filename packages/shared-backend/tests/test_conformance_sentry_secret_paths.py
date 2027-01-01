"""Conformance: every backend checks that its secret-in-the-path routes are scrubbed from Sentry, and that a signed-out path parameter is secret-named or public.

The check needs the app's own routes, so it runs in each app's suite
(``tests/test_sentry_secret_paths.py``); this suite reads that file. The scrub is
generic (see ``platform_shared.core.sentry_path_scrubbing``), so a new route needs
nothing listed, and the app's test fails when the scrub is off or can't read a route.
"""
from __future__ import annotations

import ast

import pytest

from tests.conformance_support import _ALL_APPS, _REPO_ROOT, _SCAFFOLD_BACKEND

_HELPERS = {
    "secret_path_route_problems": "platform_shared.testing.secret_path_routes",
    "public_path_parameter_problems": "platform_shared.testing.public_path_parameters",
}


def _asserts_no_problems(source: str, helper: str) -> bool:
    tree = ast.parse(source)
    module = _HELPERS[helper]
    imported = any(
        isinstance(node, ast.ImportFrom) and node.module == module and any(a.name == helper for a in node.names)
        for node in ast.walk(tree)
    )
    asserted = any(
        isinstance(test := node.test, ast.Compare)
        and isinstance(test.left, ast.Call)
        and isinstance(test.left.func, ast.Name)
        and test.left.func.id == helper
        and isinstance(test.ops[0], ast.Eq)
        and isinstance(test.comparators[0], ast.List)
        and not test.comparators[0].elts
        for node in ast.walk(tree)
        if isinstance(node, ast.Assert)
    )
    return imported and asserted


@pytest.mark.parametrize("helper", _HELPERS)
@pytest.mark.parametrize(
    "backend",
    [("apps", app, "backend") for app in _ALL_APPS] + [_SCAFFOLD_BACKEND],
    ids=[*_ALL_APPS, "scaffold"],
)
def test_every_backend_runs_the_secret_path_checks(backend: tuple[str, ...], helper: str) -> None:
    path = _REPO_ROOT.joinpath(*backend, "tests", "test_sentry_secret_paths.py")
    assert path.is_file() and _asserts_no_problems(path.read_text(encoding="utf-8"), helper), (
        f"{'/'.join(backend)}/tests/test_sentry_secret_paths.py must assert "
        f"{helper}(app, ...) == [] (from {_HELPERS[helper]})"
    )


def test_the_check_reads_an_empty_comparison_only() -> None:
    helper = "secret_path_route_problems"
    good = f"from {_HELPERS[helper]} import {helper}\n\ndef test_x():\n    assert {helper}(app) == []\n"
    assert _asserts_no_problems(good, helper)
    assert not _asserts_no_problems(good.replace("== []", "== ['x']"), helper)
    assert not _asserts_no_problems(good.replace(f"from {_HELPERS[helper]} import {helper}\n", ""), helper)
    assert not _asserts_no_problems(good, "public_path_parameter_problems")
