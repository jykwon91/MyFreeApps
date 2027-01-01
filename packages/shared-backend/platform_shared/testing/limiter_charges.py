"""Does a function charge a rate limiter? Read from its source, with names looked up at runtime.

``charges_a_limiter(fn)`` is True when ``fn``'s body calls ``check`` or
``try_acquire`` on a ``RateLimiter`` / ``ClientNetworkLimiter`` (reading one, with
``retry_after_seconds`` or ``isinstance``, charges nothing). A limiter (or a dict,
list or tuple holding one) handed to a function of the apps' own code counts when
that function charges it, as ``check_provider_webhook_limit(limiter, request, route)``
and ``check_user_rate_limit(user_id, limiter)`` do: the call is followed with the
limiter bound to its parameter. Names are looked up the way Python would find them
when ``fn`` runs: a plain local assignment or ``for`` target, a default argument, a
closure cell, the module's globals, then attributes of what those hold
(``rate_limit.login_limiter``, ``self._limiter``, ``LIMITS["x"]``). Attributes are
read with ``inspect.getattr_static``, so no property runs. A function defined
inside ``fn`` is read only when ``fn`` calls it; a lambda's body is read as part of
``fn`` (it is passed on as a callback, ``charge_sender=lambda: limits.charge_sender(...)``).

A call to another function of the apps' own code (``own_packages``: ``app`` and
``platform_shared`` by default) is followed, up to ``MAX_CALL_DEPTH`` calls down,
so a route that calls a service that checks the limiter counts. It is a reading
of the code, not of one request's path: a limiter charged only on one branch
still counts.
"""
from __future__ import annotations

import ast
import builtins
import inspect
import textwrap
import types
from collections.abc import Callable, Iterator
from typing import Any

from platform_shared.core.rate_limit import ClientNetworkLimiter, RateLimiter

LIMITER_TYPES: tuple[type, ...] = (RateLimiter, ClientNetworkLimiter)
# The methods that record an attempt (and refuse an over-budget one).
LIMITER_METHODS = frozenset({"check", "try_acquire"})
MAX_CALL_DEPTH = 4
DEFAULT_OWN_PACKAGES: tuple[str, ...] = ("app", "platform_shared")

_UNRESOLVED = object()


def is_limiter(value: object) -> bool:
    """A limiter, or a dict, list, tuple or set holding one."""
    if isinstance(value, LIMITER_TYPES):
        return True
    if isinstance(value, dict):
        return any(is_limiter(item) for item in value.values())
    if isinstance(value, list | tuple | set | frozenset):
        return any(is_limiter(item) for item in value)
    return False


def _function_of(value: object) -> tuple[types.FunctionType, object | None] | None:
    """The plain function behind ``value`` and the object bound to its first argument, if any."""
    if isinstance(value, types.MethodType) and isinstance(value.__func__, types.FunctionType):
        return value.__func__, value.__self__
    if isinstance(value, staticmethod | classmethod):
        inner = value.__func__
        return (inner, None) if isinstance(inner, types.FunctionType) else None
    if isinstance(value, types.FunctionType):
        return inspect.unwrap(value), None
    if not isinstance(value, type) and callable(value):
        call = inspect.getattr_static(type(value), "__call__", None)
        if isinstance(call, types.FunctionType):
            return call, value
    return None


def _static_attribute(owner: object, name: str) -> object:
    try:
        found = inspect.getattr_static(owner, name)
    except AttributeError:
        return _UNRESOLVED
    if isinstance(owner, types.ModuleType) or isinstance(owner, type):
        return found
    if isinstance(found, types.FunctionType):
        return types.MethodType(found, owner)
    if isinstance(found, property):
        return _UNRESOLVED
    return found


class _Scope:
    """What the names in one function refer to while it runs."""

    def __init__(
        self,
        fn: types.FunctionType,
        tree: ast.FunctionDef | ast.AsyncFunctionDef,
        bound: object | None,
        arguments: dict[str, object],
    ):
        self.values: dict[str, object] = dict(vars(builtins))
        self.values.update(fn.__globals__)
        for name, cell in zip(fn.__code__.co_freevars, fn.__closure__ or (), strict=True):
            try:
                self.values[name] = cell.cell_contents
            except ValueError:  # an empty cell
                continue
        parameters = list(inspect.signature(fn).parameters.values())
        for parameter in parameters:
            if parameter.default is not inspect.Parameter.empty:
                self.values[parameter.name] = parameter.default
        if bound is not None and parameters:
            self.values[parameters[0].name] = bound
        self.values.update(arguments)
        self.assignments: dict[str, ast.expr] = {}
        for node in _own_nodes(tree):
            if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
                self.assignments[node.targets[0].id] = node.value
            elif isinstance(node, ast.AnnAssign) and isinstance(node.target, ast.Name) and node.value is not None:
                self.assignments[node.target.id] = node.value
            elif isinstance(node, ast.For | ast.AsyncFor) and isinstance(node.target, ast.Name):
                # An item of what it loops over: a limiter when the container holds one.
                self.assignments[node.target.id] = ast.Subscript(value=node.iter, slice=ast.Constant(0))

    def resolve(self, node: ast.AST, seen: frozenset[str] = frozenset()) -> object:
        if isinstance(node, ast.Name):
            if node.id in self.assignments and node.id not in seen:
                return self.resolve(self.assignments[node.id], seen | {node.id})
            return self.values.get(node.id, _UNRESOLVED)
        if isinstance(node, ast.Attribute):
            owner = self.resolve(node.value, seen)
            return _UNRESOLVED if owner is _UNRESOLVED else _static_attribute(owner, node.attr)
        if isinstance(node, ast.Subscript):
            container = self.resolve(node.value, seen)
            if is_limiter(container):
                return container
            return _UNRESOLVED
        if isinstance(node, ast.Await):
            return self.resolve(node.value, seen)
        return _UNRESOLVED


def _source_tree(fn: types.FunctionType) -> ast.FunctionDef | ast.AsyncFunctionDef | None:
    try:
        source = textwrap.dedent(inspect.getsource(fn))
    except (OSError, TypeError):
        return None
    try:
        module = ast.parse(source)
    except SyntaxError:  # a lambda's line, or a decorator continuation
        return None
    first = module.body[0] if module.body else None
    return first if isinstance(first, ast.FunctionDef | ast.AsyncFunctionDef) else None


# A lambda's body is read as part of the function: it is an expression, handed on as a callback.
_NESTED_SCOPES = (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)


def _own_nodes(tree: ast.FunctionDef | ast.AsyncFunctionDef) -> Iterator[ast.AST]:
    """Every node of ``tree``'s body, but not the bodies of functions or classes defined in it."""
    pending: list[ast.AST] = list(tree.body)
    while pending:
        node = pending.pop()
        yield node
        if not isinstance(node, _NESTED_SCOPES):
            pending.extend(ast.iter_child_nodes(node))


def _limiter_arguments(fn: types.FunctionType, bound: object | None, call: ast.Call, scope: _Scope) -> dict[str, object]:
    """The callee's parameters that ``call`` binds to a limiter (or a container of them)."""
    if any(isinstance(argument, ast.Starred) for argument in call.args) or any(
        keyword.arg is None for keyword in call.keywords
    ):
        return {}
    positional = [scope.resolve(argument) for argument in call.args]
    keywords = {keyword.arg: scope.resolve(keyword.value) for keyword in call.keywords if keyword.arg}
    if bound is not None:
        positional.insert(0, bound)
    try:
        bound_arguments = inspect.signature(fn).bind_partial(*positional, **keywords)
    except TypeError:
        return {}
    return {name: value for name, value in bound_arguments.arguments.items() if is_limiter(value)}


class LimiterChargeReader:
    """Reads functions for limiter charges, remembering each function's answer."""

    def __init__(self, own_packages: tuple[str, ...] = DEFAULT_OWN_PACKAGES) -> None:
        self._own_packages = own_packages
        self._answers: dict[tuple[int, int], bool] = {}

    def _is_own(self, fn: types.FunctionType) -> bool:
        module = fn.__module__ or ""
        return any(module == package or module.startswith(f"{package}.") for package in self._own_packages)

    def charges_a_limiter(self, target: Callable[..., Any] | object, depth: int = 0) -> bool:
        """True when ``target`` (a function, bound method or callable object) charges a limiter."""
        found = _function_of(target)
        if found is None:
            return False
        fn, bound = found
        return self._function_charges(fn, bound, {}, depth)

    def _function_charges(
        self, fn: types.FunctionType, bound: object | None, arguments: dict[str, object], depth: int,
    ) -> bool:
        if not self._is_own(fn) or depth > MAX_CALL_DEPTH:
            return False
        key = (id(fn), id(bound), tuple(sorted((name, id(value)) for name, value in arguments.items())))
        if key in self._answers:
            return self._answers[key]
        self._answers[key] = False  # a recursive call reads as "not yet"
        tree = _source_tree(fn)
        answer = tree is not None and self._body_charges(fn, tree, bound, arguments, depth)
        self._answers[key] = answer
        return answer

    def _body_charges(
        self,
        fn: types.FunctionType,
        tree: ast.FunctionDef | ast.AsyncFunctionDef,
        bound: object | None,
        arguments: dict[str, object],
        depth: int,
    ) -> bool:
        scope = _Scope(fn, tree, bound, arguments)
        for call in (node for node in _own_nodes(tree) if isinstance(node, ast.Call)):
            callee = call.func
            if isinstance(callee, ast.Attribute) and callee.attr in LIMITER_METHODS:
                if is_limiter(scope.resolve(callee.value)):
                    return True
            found = _function_of(scope.resolve(callee))
            if found is None:
                continue
            callee_fn, callee_bound = found
            callee_arguments = _limiter_arguments(callee_fn, callee_bound, call, scope)
            if self._function_charges(callee_fn, callee_bound, callee_arguments, depth + 1):
                return True
        return False


def charges_a_limiter(target: Callable[..., Any] | object, own_packages: tuple[str, ...] = DEFAULT_OWN_PACKAGES) -> bool:
    """One-off ``LimiterChargeReader(own_packages).charges_a_limiter(target)``."""
    return LimiterChargeReader(own_packages).charges_a_limiter(target)
