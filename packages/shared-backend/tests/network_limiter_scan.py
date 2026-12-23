"""Find an app's module-level rate limiters, and the plain ones charged to a client network.

A ``ClientNetworkLimiter`` caps the IPv6 /64 and the /48 around it; a plain
``RateLimiter`` keyed on ``client_network_key`` caps the /64 only, so one /48
gets 65,536 budgets. Limiters sit at module level in every app, so the
conformance test reads each as ``(module, name)`` and checks two things:

- ``plain_limiters_on_a_network_key``: no plain ``RateLimiter`` is charged with
  a ``client_network_key`` / ``client_wide_network_key`` key (directly, in an
  f-string, or through a variable assigned from one), whether in the module
  that defines it or in one that imports it. Per-user limiters, and limiters
  with another key (a phone hash, one global key), are not flagged.
- ``client_network_limiters``: every ``ClientNetworkLimiter`` is listed, so the
  app's own suite is held to checking each one.

A route that is reachable without signing in therefore can't take a plain
limiter keyed on its caller's network: that is the only way an anonymous
route has to charge one caller.
"""
from __future__ import annotations

import ast
from pathlib import Path

_PLAIN = "RateLimiter"
_TWO_TIER = "ClientNetworkLimiter"
_CHARGES = frozenset({"check", "try_acquire", "retry_after_seconds"})
_NETWORK_KEYS = frozenset({"client_network_key", "client_wide_network_key"})


def _module_name(path: Path, root: Path) -> str:
    parts = [root.name, *path.relative_to(root).with_suffix("").parts]
    return ".".join(parts[:-1] if parts[-1] == "__init__" else parts)


def _constructed(node: ast.AST) -> str | None:
    """``RateLimiter`` or ``ClientNetworkLimiter`` when ``node`` builds one."""
    if isinstance(node, ast.Call):
        func = node.func
        name = func.id if isinstance(func, ast.Name) else func.attr if isinstance(func, ast.Attribute) else None
        if name in {_PLAIN, _TWO_TIER}:
            return name
    return None


def _module_level_limiters(tree: ast.Module) -> dict[str, str]:
    """Each module-level name bound to a new limiter -> the class it is."""
    found: dict[str, str] = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name):
            kind = _constructed(node.value)
            if kind:
                found[node.targets[0].id] = kind
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
            kind = _constructed(node.value)
            if kind:
                found[node.target.id] = kind
    return found


def _holds_network_key(node: ast.AST, network_names: set[str]) -> bool:
    for child in ast.walk(node):
        if isinstance(child, ast.Call):
            func = child.func
            called = func.id if isinstance(func, ast.Name) else func.attr if isinstance(func, ast.Attribute) else None
            if called in _NETWORK_KEYS:
                return True
        if isinstance(child, ast.Name) and isinstance(child.ctx, ast.Load) and child.id in network_names:
            return True
    return False


def _network_names(tree: ast.Module) -> set[str]:
    """Names assigned from a network key anywhere in the file, followed through re-assignment."""
    names: set[str] = set()
    assigns = [n for n in ast.walk(tree) if isinstance(n, (ast.Assign, ast.AnnAssign)) and n.value is not None]
    while True:
        before = len(names)
        for node in assigns:
            if _holds_network_key(node.value, names):
                targets = node.targets if isinstance(node, ast.Assign) else [node.target]
                names |= {t.id for target in targets for t in ast.walk(target) if isinstance(t, ast.Name)}
        if len(names) == before:
            return names


def _charged_on_a_network_key(tree: ast.Module) -> set[str]:
    """Names of limiters this file charges (``name.check(...)`` or ``mod.name.check(...)``) with a network key."""
    network_names = _network_names(tree)
    charged: set[str] = set()
    for node in ast.walk(tree):
        if not (isinstance(node, ast.Call) and isinstance(node.func, ast.Attribute) and node.func.attr in _CHARGES):
            continue
        owner = node.func.value
        name = owner.id if isinstance(owner, ast.Name) else owner.attr if isinstance(owner, ast.Attribute) else None
        arguments = [*node.args, *(k.value for k in node.keywords)]
        if name and any(_holds_network_key(argument, network_names) for argument in arguments):
            charged.add(name)
    return charged


def _parsed(root: Path) -> list[tuple[str, ast.Module]]:
    return [
        (_module_name(path, root), ast.parse(path.read_text(encoding="utf-8")))
        for path in sorted(root.rglob("*.py"))
    ]


def client_network_limiters(root: Path) -> set[tuple[str, str]]:
    """``(module, name)`` of every module-level ``ClientNetworkLimiter`` under ``root`` (an ``app`` directory)."""
    return {
        (module, name)
        for module, tree in _parsed(root)
        for name, kind in _module_level_limiters(tree).items()
        if kind == _TWO_TIER
    }


def plain_limiters_on_a_network_key(root: Path) -> set[tuple[str, str]]:
    """``(module, name)`` of every module-level plain ``RateLimiter`` under ``root`` charged with a network key."""
    parsed = _parsed(root)
    plain = {
        name: module
        for module, tree in parsed
        for name, kind in _module_level_limiters(tree).items()
        if kind == _PLAIN
    }
    charged = {name for _, tree in parsed for name in _charged_on_a_network_key(tree)}
    return {(module, name) for name, module in plain.items() if name in charged}
