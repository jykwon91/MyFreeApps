"""Find rate limiters keyed on the raw client IP, for the conformance test.

A limiter call is ``<anything>.check(...)``, ``<anything>.retry_after_seconds(...)``
or ``check_with_retry_after(...)``. Its key is raw when it holds a raw client
IP, directly, in an f-string, or through a variable assigned from one
(including ``+=``). A raw client IP is:

- a ``get_client_ip(...)`` call, under any name it was imported as;
- ``<request>.client.host``, also as ``getattr(<request>.client, "host")``;
- the ASGI scope's client, ``<request>.scope["client"]`` or ``.scope.get("client")``;
- a read of the ``X-Forwarded-For`` or ``X-Real-IP`` header.

Only ``client_network_key(...)`` and ``client_wide_network_key(...)`` (under any
import name) make a key safe. ``network_of`` doesn't: ``network_of(ip,
ipv6_prefix=128)`` is the raw address again. A raw IP anywhere else (audit
rows, log lines, Turnstile's ``remoteip``) is not a limiter key and is not
reported. Module-level code is scanned as well as functions.
"""
from __future__ import annotations

import ast
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from pathlib import Path

_LIMITER_METHODS = frozenset({"check", "retry_after_seconds"})
_LIMITER_FUNCTIONS = frozenset({"check_with_retry_after"})
_SAFE_KEYS = frozenset({"client_network_key", "client_wide_network_key"})
_RAW_IP_FUNCTIONS = frozenset({"get_client_ip"})
_RAW_IP_HEADERS = frozenset({"x-forwarded-for", "x-real-ip"})
_HEADER_READS = frozenset({"get", "getlist"})
FUNCTION_DEFS = (ast.FunctionDef, ast.AsyncFunctionDef)
FUNCTION_SCOPES = (*FUNCTION_DEFS, ast.Lambda)


@dataclass(frozen=True)
class _Names:
    """What ``get_client_ip`` and the safe key functions are called in one module."""

    raw: frozenset[str]
    safe: frozenset[str]


def imported_names(module: ast.Module, wanted: frozenset[str]) -> frozenset[str]:
    """Each name in ``wanted`` plus the alias it is imported under in ``module`` (``import x as y``)."""
    names = set(wanted)
    for node in ast.walk(module):
        if isinstance(node, ast.ImportFrom):
            names.update(alias.asname for alias in node.names if alias.name in wanted and alias.asname)
    return frozenset(names)


def _imported_names(module: ast.Module) -> _Names:
    return _Names(
        raw=imported_names(module, _RAW_IP_FUNCTIONS),
        safe=imported_names(module, _SAFE_KEYS),
    )


def called_name(call: ast.Call) -> str | None:
    if isinstance(call.func, ast.Name):
        return call.func.id
    if isinstance(call.func, ast.Attribute):
        return call.func.attr
    return None


def _is_headers(node: ast.AST) -> bool:
    return _is_attribute(node, "headers")


def _names_a_raw_ip_header(node: ast.AST | None) -> bool:
    return isinstance(node, ast.Constant) and isinstance(node.value, str) and node.value.lower() in _RAW_IP_HEADERS


def _is_attribute(node: ast.AST, attr: str) -> bool:
    return isinstance(node, ast.Attribute) and node.attr == attr


def _is_string(node: ast.AST | None, value: str) -> bool:
    return isinstance(node, ast.Constant) and node.value == value


def _is_client_host_getattr(call: ast.Call) -> bool:
    return (
        isinstance(call.func, ast.Name)
        and call.func.id == "getattr"
        and len(call.args) >= 2
        and _is_attribute(call.args[0], "client")
        and _is_string(call.args[1], "host")
    )


def _is_raw_ip_source(node: ast.AST, names: _Names) -> bool:
    if isinstance(node, ast.Call):
        if called_name(node) in names.raw or _is_client_host_getattr(node):
            return True
        func = node.func
        if isinstance(func, ast.Attribute) and func.attr in _HEADER_READS and node.args:
            if _is_headers(func.value):
                return _names_a_raw_ip_header(node.args[0])
            return _is_attribute(func.value, "scope") and _is_string(node.args[0], "client")
    if isinstance(node, ast.Subscript):
        if _is_headers(node.value):
            return _names_a_raw_ip_header(node.slice)
        return _is_attribute(node.value, "scope") and _is_string(node.slice, "client")
    if isinstance(node, ast.Attribute) and node.attr == "host":
        return _is_attribute(node.value, "client")
    return False


def _holds_raw_ip(node: ast.AST, tainted: set[str], names: _Names) -> bool:
    if isinstance(node, ast.Call) and called_name(node) in names.safe:
        return False
    if _is_raw_ip_source(node, names):
        return True
    if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load) and node.id in tainted:
        return True
    return any(_holds_raw_ip(child, tainted, names) for child in ast.iter_child_nodes(node))


def assigned_names(target: ast.AST) -> set[str]:
    return {n.id for n in ast.walk(target) if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Store)}


def _own_nodes(module: ast.Module) -> Iterator[ast.AST]:
    """Module-level nodes, without descending into function bodies."""
    pending: list[ast.AST] = [module]
    while pending:
        node = pending.pop()
        yield node
        pending.extend(c for c in ast.iter_child_nodes(node) if not isinstance(c, FUNCTION_SCOPES))


def nodes_of(scope: ast.AST) -> list[ast.AST]:
    # A function sees its closures' names, so it is walked whole; the module
    # is walked without its functions, whose locals aren't module names.
    if isinstance(scope, ast.Module):
        return list(_own_nodes(scope))
    return list(ast.walk(scope))


def tainted_names(
    nodes: list[ast.AST], tainted: set[str], holds: Callable[[ast.AST, set[str]], bool],
) -> set[str]:
    """Names assigned from an expression ``holds`` flags, followed through re-assignments (``+=`` too)."""
    tainted = set(tainted)
    while True:
        before = len(tainted)
        for node in nodes:
            if isinstance(node, ast.Assign) and holds(node.value, tainted):
                for target in node.targets:
                    tainted |= assigned_names(target)
            elif isinstance(node, ast.AnnAssign | ast.NamedExpr | ast.AugAssign) and node.value is not None:
                if holds(node.value, tainted):
                    tainted |= assigned_names(node.target)
        if len(tainted) == before:
            return tainted


def _raw_ip_names(nodes: list[ast.AST], tainted: set[str], names: _Names) -> set[str]:
    """Names that hold a raw client IP, followed through re-assignments."""
    return tainted_names(nodes, tainted, lambda value, known: _holds_raw_ip(value, known, names))


def _is_limiter_call(call: ast.Call) -> bool:
    if isinstance(call.func, ast.Attribute):
        return call.func.attr in _LIMITER_METHODS
    return isinstance(call.func, ast.Name) and call.func.id in _LIMITER_FUNCTIONS


def raw_ip_limiter_lines(source: str) -> list[int]:
    """Line numbers in ``source`` of limiter calls keyed on the raw client IP."""
    module = ast.parse(source)
    names = _imported_names(module)
    module_nodes = nodes_of(module)
    module_tainted = _raw_ip_names(module_nodes, set(), names)
    lines: set[int] = set()
    for scope in [module, *(n for n in ast.walk(module) if isinstance(n, FUNCTION_SCOPES))]:
        nodes = module_nodes if scope is module else nodes_of(scope)
        tainted = _raw_ip_names(nodes, module_tainted, names)
        for node in nodes:
            if isinstance(node, ast.Call) and _is_limiter_call(node):
                arguments = [*node.args, *(k.value for k in node.keywords)]
                if any(_holds_raw_ip(argument, tainted, names) for argument in arguments):
                    lines.add(node.lineno)
    return sorted(lines)


def raw_ip_limiters_under(root: Path, repo_root: Path) -> list[str]:
    """``path:line`` of every raw-IP limiter key in the Python files under ``root``."""
    return [
        f"{path.relative_to(repo_root)}:{line}"
        for path in sorted(root.rglob("*.py"))
        for line in raw_ip_limiter_lines(path.read_text(encoding="utf-8"))
    ]
