"""Find an app's module-level rate limiters, and the plain ones charged on a client network.

A ``ClientNetworkLimiter`` caps the IPv6 /64 and the /48 around it; a plain
``RateLimiter`` keyed on ``client_network_key`` caps the /64 only, so one /48
gets 65,536 budgets. Limiters sit at module level in every app, so the
conformance test reads each as ``(module, name)`` and checks two things:

- ``plain_limiters_on_a_network_key``: no plain ``RateLimiter`` is charged on a
  client network key. A call charges a limiter when it is a method of it
  (``limiter.check(key)``) or takes it as an argument
  (``check_with_retry_after(limiter, key)``, ``check_user_rate_limit(key,
  limiter)``), and another argument holds ``client_network_key(...)`` /
  ``client_wide_network_key(...)``: directly, in an f-string, through a
  variable (``=``, ``+=``) or through a function of the same file that returns
  one. Limiters are matched by ``(module, name)``, followed through imports
  (``from x import limiter as l``, ``rate_limit.limiter``, a re-export), under
  any import name for the classes and the key functions, and a limiter held in
  a module-level dict, list or tuple counts as its container.
- ``client_network_limiters``: every ``ClientNetworkLimiter`` is listed, so the
  app's own suite is held to checking each one.

So no route can charge one caller's network under a /64-only budget. What it
cannot see: a plain limiter on an anonymous route with another key (one global
key, or a key built in another file), and a limiter made inside a function.
Per-user limiters and those with a global key stay plain ``RateLimiter``s. The
anonymous-route probe (``platform_shared.testing.anonymous_route_probe``) covers
the first gap by sending each anonymous route a request and requiring a charge
keyed on the caller's network.

It shares the key-following code (aliases, ``+=``, scopes) with
``raw_ip_limiter_keys`` so the two scans cannot drift apart.
"""
from __future__ import annotations

import ast
from dataclasses import dataclass, field
from pathlib import Path

from tests.raw_ip_limiter_keys import FUNCTION_DEFS, FUNCTION_SCOPES, called_name, imported_names, nodes_of, tainted_names

_PLAIN = "RateLimiter"
_TWO_TIER = "ClientNetworkLimiter"
_NETWORK_KEYS = frozenset({"client_network_key", "client_wide_network_key"})
_LimiterId = tuple[str, str]
_MAX_REEXPORT_HOPS = 5


def _module_name(path: Path, root: Path) -> str:
    parts = [root.name, *path.relative_to(root).with_suffix("").parts]
    return ".".join(parts[:-1] if parts[-1] == "__init__" else parts)


@dataclass
class _Module:
    name: str
    tree: ast.Module
    classes: dict[str, str] = field(default_factory=dict)  # local class name -> RateLimiter | ClientNetworkLimiter
    imports: dict[str, tuple[str, str]] = field(default_factory=dict)  # local name -> (module, name there)
    limiters: dict[str, str] = field(default_factory=dict)  # module-level name -> kind
    network_key_names: frozenset[str] = frozenset()


def _load(path: Path, root: Path) -> _Module:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    module = _Module(name=_module_name(path, root), tree=tree)
    for kind in (_PLAIN, _TWO_TIER):
        module.classes.update({local: kind for local in imported_names(tree, frozenset({kind}))})
    module.network_key_names = imported_names(tree, _NETWORK_KEYS)
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.module and not node.level:
            for alias in node.names:
                module.imports[alias.asname or alias.name] = (node.module, alias.name)
        elif isinstance(node, ast.Import):
            for alias in node.names:
                if alias.asname:
                    module.imports[alias.asname] = (alias.name.rpartition(".")[0], alias.name.rpartition(".")[2])
    return module


def _kind_of(value: ast.AST, module: _Module) -> str | None:
    """``RateLimiter`` / ``ClientNetworkLimiter`` when ``value`` builds one, or a dict/list/tuple holding some.

    A container holding any plain limiter is plain, so the stricter rule wins.
    """
    if isinstance(value, ast.Call):
        name = called_name(value)
        return module.classes.get(name) if name else None
    if isinstance(value, ast.Dict | ast.List | ast.Tuple | ast.Set):
        children = value.values if isinstance(value, ast.Dict) else value.elts
        kinds = {kind for child in children if (kind := _kind_of(child, module))}
        return _PLAIN if _PLAIN in kinds else (_TWO_TIER if kinds else None)
    return None


def _module_level_limiters(module: _Module) -> dict[str, str]:
    found: dict[str, str] = {}
    for node in module.tree.body:
        if isinstance(node, ast.Assign) and isinstance(node.targets[0], ast.Name):
            target, value = node.targets[0].id, node.value
        elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
            target, value = node.target.id, node.value
        else:
            continue
        kind = _kind_of(value, module)
        if kind:
            found[target] = kind
    return found


class _Index:
    """Every module under one ``app`` directory, and what its limiter names refer to."""

    def __init__(self, root: Path) -> None:
        self.modules = {m.name: m for m in (_load(path, root) for path in sorted(root.rglob("*.py")))}
        for module in self.modules.values():
            module.limiters = _module_level_limiters(module)

    def resolve(self, module_name: str, name: str, hops: int = 0) -> _LimiterId | None:
        """The ``(module, name)`` where limiter ``name`` is defined, following re-exports."""
        module = self.modules.get(module_name)
        if module is None or hops > _MAX_REEXPORT_HOPS:
            return None
        if name in module.limiters:
            return module_name, name
        origin = module.imports.get(name)
        return self.resolve(origin[0], origin[1], hops + 1) if origin else None

    def limiter_ref(self, node: ast.AST, module: _Module) -> _LimiterId | None:
        """The limiter ``node`` names (``limiter``, ``mod.limiter``, ``LIMITS["a"]``), if it names one."""
        if isinstance(node, ast.Subscript):
            return self.limiter_ref(node.value, module)
        if isinstance(node, ast.Name):
            return self.resolve(module.name, node.id)
        if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name):
            origin = module.imports.get(node.value.id)
            if origin:
                return self.resolve(f"{origin[0]}.{origin[1]}", node.attr)
        return None

    def kind(self, limiter: _LimiterId) -> str:
        return self.modules[limiter[0]].limiters[limiter[1]]


def _holds_network_key(node: ast.AST, tainted: set[str], keys: frozenset[str]) -> bool:
    if isinstance(node, ast.Call) and called_name(node) in keys:
        return True
    if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load) and node.id in tainted:
        return True
    return any(_holds_network_key(child, tainted, keys) for child in ast.iter_child_nodes(node))


def _key_helpers(module: _Module) -> frozenset[str]:
    """Names of this file's functions that return a network key, so ``limiter.check(_key(request))`` is seen."""
    keys = set(module.network_key_names)
    functions = [n for n in ast.walk(module.tree) if isinstance(n, FUNCTION_DEFS)]
    while True:
        before = len(keys)
        for function in functions:
            nodes = nodes_of(function)
            tainted = tainted_names(nodes, set(), lambda value, known: _holds_network_key(value, known, frozenset(keys)))
            returns = (n.value for n in nodes if isinstance(n, ast.Return) and n.value is not None)
            if any(_holds_network_key(value, tainted, frozenset(keys)) for value in returns):
                keys.add(function.name)
        if len(keys) == before:
            return frozenset(keys)


def _charged_on_a_network_key(index: _Index, module: _Module) -> set[_LimiterId]:
    keys = _key_helpers(module)

    def holds(value: ast.AST, known: set[str]) -> bool:
        return _holds_network_key(value, known, keys)

    module_nodes = nodes_of(module.tree)
    module_tainted = tainted_names(module_nodes, set(), holds)
    charged: set[_LimiterId] = set()
    for scope in [module.tree, *(n for n in ast.walk(module.tree) if isinstance(n, FUNCTION_SCOPES))]:
        nodes = module_nodes if scope is module.tree else nodes_of(scope)
        tainted = tainted_names(nodes, module_tainted, holds)
        for call in (n for n in nodes if isinstance(n, ast.Call)):
            operands = [*call.args, *(k.value for k in call.keywords)]
            if isinstance(call.func, ast.Attribute):
                operands.append(call.func.value)
            refs = {ref for operand in operands if (ref := index.limiter_ref(operand, module))}
            others = [o for o in operands if not index.limiter_ref(o, module)]
            if refs and any(holds(o, tainted) for o in others):
                charged |= refs
    return charged


def client_network_limiters(root: Path) -> set[_LimiterId]:
    """``(module, name)`` of every module-level ``ClientNetworkLimiter`` under ``root`` (an ``app`` directory)."""
    index = _Index(root)
    return {
        (module.name, name)
        for module in index.modules.values()
        for name, kind in module.limiters.items()
        if kind == _TWO_TIER
    }


def plain_limiters_on_a_network_key(root: Path) -> set[_LimiterId]:
    """``(module, name)`` of every module-level plain ``RateLimiter`` under ``root`` charged on a network key."""
    index = _Index(root)
    charged = {ref for module in index.modules.values() for ref in _charged_on_a_network_key(index, module)}
    return {ref for ref in charged if index.kind(ref) == _PLAIN}
