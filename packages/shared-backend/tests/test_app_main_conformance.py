"""Every backend ``main.py`` (and the scaffold's) shares the request-audit middleware and reads its root path from settings.

The scaffold once carried an inline copy of the JWT audit middleware: it logged raw request paths
(some carry tokens, which ``RequestAuditMiddleware`` replaces with the route template) and every
app made from it inherited that. ``root_path`` comes from ``settings.backend_root_path`` so one
setting moves the whole app; imports sit at the top of the file.
"""

from __future__ import annotations

import ast
import re
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from platform_shared.core.settings import BaseAppSettings
from platform_shared.infra import render as _render

_REPO_ROOT = Path(__file__).resolve().parents[3]
_MAINS = [f"apps/{app}/backend/app/main.py" for app in _render._list_apps(_REPO_ROOT)] + [
    "infra/templates/scaffold/backend/app/main.py"
]


def _tree(rel: str) -> ast.Module:
    return ast.parse((_REPO_ROOT / rel).read_text(encoding="utf-8"))


def test_every_main_is_walked() -> None:
    assert len(_MAINS) >= 8
    assert all((_REPO_ROOT / rel).exists() for rel in _MAINS)


def _inline_middlewares(tree: ast.Module) -> list[str]:
    """Middleware written inside main.py under any name: an ``@app.middleware(...)`` function or a ``BaseHTTPMiddleware`` subclass."""
    decorated = [
        node.name
        for node in ast.walk(tree)
        if isinstance(node, ast.FunctionDef | ast.AsyncFunctionDef)
        and any(
            isinstance(d, ast.Call) and isinstance(d.func, ast.Attribute) and d.func.attr == "middleware" for d in node.decorator_list
        )
    ]
    subclasses = [
        node.name
        for node in ast.walk(tree)
        if isinstance(node, ast.ClassDef)
        and any(isinstance(base, ast.Name | ast.Attribute) and ast.unparse(base).endswith("BaseHTTPMiddleware") for base in node.bases)
    ]
    return decorated + subclasses


def test_a_renamed_inline_middleware_is_found() -> None:
    renamed = ast.parse("@app.middleware('http')\nasync def stamp_actor(request, call_next):\n    return await call_next(request)\n")
    subclass = ast.parse("class Actor(BaseHTTPMiddleware):\n    pass\n")
    assert _inline_middlewares(renamed) == ["stamp_actor"]
    assert _inline_middlewares(subclass) == ["Actor"]
    assert not _inline_middlewares(ast.parse("app.add_middleware(RequestAuditMiddleware, secret_key=settings.secret_key)\n"))


def test_a_fastapi_call_without_root_path_is_found() -> None:
    assert _fastapi_root_paths(ast.parse("app = FastAPI(title='x')\n")) == [None]
    [value] = _fastapi_root_paths(ast.parse("app = FastAPI(root_path=settings.backend_root_path)\n"))
    assert value is not None and ast.unparse(value) == "settings.backend_root_path"


@pytest.mark.parametrize("rel", _MAINS)
def test_audit_middleware_is_the_shared_one(rel: str) -> None:
    inline = _inline_middlewares(_tree(rel))
    assert not inline, f"{rel} has inline middleware {inline}; use the shared one (RequestAuditMiddleware for the audit actor)"
    source = (_REPO_ROOT / rel).read_text(encoding="utf-8")
    assert "app.add_middleware(RequestAuditMiddleware, secret_key=settings.secret_key)" in source


def _fastapi_kwargs(tree: ast.Module, name: str) -> list[ast.expr | None]:
    """The ``name`` keyword's value in every ``FastAPI(...)`` call in the file, None where it is missing."""
    return [
        next((kw.value for kw in node.keywords if kw.arg == name), None)
        for node in ast.walk(tree)
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "FastAPI"
    ]


def _fastapi_root_paths(tree: ast.Module) -> list[ast.expr | None]:
    return _fastapi_kwargs(tree, "root_path")


@pytest.mark.parametrize("rel", _MAINS)
def test_root_path_is_not_a_literal(rel: str) -> None:
    for value in _fastapi_root_paths(_tree(rel)):
        assert not isinstance(value, ast.Constant), f"{rel}: root_path={value.value!r}; use settings.backend_root_path"


@pytest.mark.parametrize("rel", _MAINS)
def test_root_path_comes_from_settings(rel: str) -> None:
    values = _fastapi_root_paths(_tree(rel))
    assert values, f"{rel}: no FastAPI(...) call found"
    assert all(v is not None and ast.unparse(v) == "settings.backend_root_path" for v in values), (
        f"{rel}: FastAPI(...) must pass root_path=settings.backend_root_path so its OpenAPI server URLs carry the /api prefix"
    )


@pytest.mark.parametrize("rel", _MAINS)
def test_slash_redirects_are_off(rel: str) -> None:
    """A missing or extra trailing slash is a 404, never a redirect.

    Starlette builds the redirect from the path Caddy forwarded, which has lost ``/api``, so
    ``GET /api/items/`` was sent to ``/items``: the website, not the API.
    """
    values = _fastapi_kwargs(_tree(rel), "redirect_slashes")
    assert values, f"{rel}: no FastAPI(...) call found"
    assert all(isinstance(v, ast.Constant) and v.value is False for v in values), (
        f"{rel}: FastAPI(...) must pass redirect_slashes=False; behind Caddy a slash redirect drops the /api prefix"
    )


def _items() -> list[str]:
    return []


def test_a_slash_redirect_behind_the_proxy_loses_the_prefix() -> None:
    """Why the redirects are off: the Location of Starlette's slash redirect leaves out ``root_path``."""
    for redirect_slashes, expected in [(True, 307), (False, 404)]:
        app = FastAPI(root_path="/api", redirect_slashes=redirect_slashes)
        app.add_api_route("/items", _items)
        response = TestClient(app, base_url="https://app.example").get("/items/", follow_redirects=False)
        assert response.status_code == expected
        if redirect_slashes:
            assert response.headers["location"] == "https://app.example/items"


_CADDYFILES = [f"apps/{app}/docker/Caddyfile.docker" for app in _render._list_apps(_REPO_ROOT)] + ["infra/templates/Caddyfile.docker.j2"]
_STRIP_PREFIX = re.compile(r"^\s*uri strip_prefix (\S+)\s*$", re.MULTILINE)


@pytest.mark.parametrize("rel", _CADDYFILES)
def test_caddy_strips_the_prefix_the_settings_default_names(rel: str) -> None:
    """The prefix Caddy strips is the one ``root_path`` puts back, or the OpenAPI servers and docs point elsewhere."""
    prefixes = set(_STRIP_PREFIX.findall((_REPO_ROOT / rel).read_text(encoding="utf-8")))
    assert prefixes == {BaseAppSettings.model_fields["backend_root_path"].default}, f"{rel} strips {sorted(prefixes)}"


# main.py files that still import mid-file (MyBookkeeper wires a route table after its first statements);
# a file that no longer does fails `test_pending_late_imports_still_late`, so this list only shrinks.
_LATE_IMPORTS_PENDING = {"apps/mybookkeeper/backend/app/main.py"}


def _late_import_lines(rel: str) -> list[int]:
    body = _tree(rel).body
    first_code = next(
        (i for i, n in enumerate(body) if not isinstance(n, (ast.Import, ast.ImportFrom)) and not (isinstance(n, ast.Expr) and isinstance(n.value, ast.Constant))),
        len(body),
    )
    return [n.lineno for n in body[first_code:] if isinstance(n, (ast.Import, ast.ImportFrom))]


@pytest.mark.parametrize("rel", [m for m in _MAINS if m not in _LATE_IMPORTS_PENDING])
def test_imports_come_before_other_statements(rel: str) -> None:
    assert not _late_import_lines(rel), f"{rel}: imports after other statements at {_late_import_lines(rel)}"


@pytest.mark.parametrize("rel", sorted(_LATE_IMPORTS_PENDING))
def test_pending_late_imports_still_late(rel: str) -> None:
    assert _late_import_lines(rel), f"{rel} has no late imports now: remove it from _LATE_IMPORTS_PENDING"
