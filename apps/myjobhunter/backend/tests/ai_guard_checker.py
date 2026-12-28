"""The structural checker behind ``test_ai_claude_callers_guarded.py``.

The import graph of ``app/`` is built from the AST (every ``import`` / ``from ... import`` form,
inside functions too). From the module that imports the Anthropic SDK the importers are walked
outward:

- a GUARD BOUNDARY (a route, a worker, a background job) must guard every function that reaches
  Claude: each LOAD of a name imported from a Claude-reaching module (a call, ``add_task(svc.fn)``,
  ``partial(svc.fn)``, ``alias = svc``) needs a guard statement that dominates it;
- an INTERNAL module (a service below a boundary) is expected and the walk goes on through it;
- anything else that reaches Claude is an unreviewed path.

A guard statement is one of exactly two shapes, written as a statement of the block that holds the
Claude call or of a block enclosing it, on an earlier line:

1. ``[x =] [await] guard(...)`` for a guard that raises (``enforce_ai_quota`` awaited,
   ``require_ai_features`` sync), whose arguments contain no Claude call;
2. ``x = await minter(...)`` directly followed by ``if x is None:`` whose body ends in ``return`` /
   ``raise`` / ``break`` / ``continue``, for a guard that answers with the budget or None
   (``background_allowance``, ``reserve_discovery_posting``).

The guard is the early warning; the backstop is the budget ``claude_service`` requires on every call
(``app.services.ai_usage.ai_budget``), which only these guards hand out.

Loads outside every function body (a decorator or a parameter default such as ``Depends(svc.fn)``,
``@router.post(dependencies=[...])``, an annotation, a module-level alias, a class attribute) have no
statement to dominate them and are flagged outright; so is a call inside an ``except (...)`` type.
Anything else does not count: a guard in a ``try`` or ``except`` body that swallows its error, an
un-awaited coroutine guard, a minter whose answer is ignored or not checked right away, a guard inside a comprehension,
``assert``, ternary, short-circuit or lambda, or one whose argument contains the Claude call. A
route is not guarded by ``Depends(...)`` or a decorator either: ``enforce_ai_quota`` takes the kind
and returns the charge, so it can't be a dependency.

This reads ``app/`` only. That the test runs at all depends on branch protection requiring ``ci-gate``.
"""
from __future__ import annotations

import ast
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]
APP = BACKEND / "app"

SDK_SEEDS = {"app.services.extraction.claude_service"}

# The shared package's own Claude clients: only the seed above may import them.
SHARED_CLIENT_NAMES = {"ExtractionService", "ResearchService", "create_with_backoff", "stream_with_backoff"}
SHARED_CLIENT_MODULES = {
    "platform_shared.extraction.service",
    "platform_shared.extraction.research",
    "platform_shared.extraction.backoff",
}
URL_GATE = "gate_url_fallback"

# How each guard is written (see the module docstring for the two accepted shapes).
RAISING_AWAITED = {"enforce_ai_quota"}
RAISING_SYNC = {"require_ai_features"}
MINTERS = {"background_allowance", "reserve_discovery_posting"}
ALL_GUARDS = RAISING_AWAITED | RAISING_SYNC | MINTERS


@dataclass(frozen=True)
class Guard:
    """What a boundary module must contain."""

    # Any one of these, as a dominating guard statement, clears a touchpoint.
    calls: tuple[str, ...] = ()
    # (callee, keyword): a call to ``callee`` passes ``keyword`` as exactly ``lambda: gate_url_fallback(user)``.
    keywords: tuple[tuple[str, str], ...] = ()
    # callee -> the guards that clear it (replaces ``calls``): access alone is not enough where a charge is due.
    required: dict[str, tuple[str, ...]] = field(default_factory=dict)
    # function -> the callees it may use unguarded (it never reaches Claude, or its caller guards it).
    exempt: dict[str, tuple[str, ...]] = field(default_factory=dict)


# Functions whose guard lives in their callers, and so must not be loaded by an unlisted module.
CALLER_GUARDED: dict[str, tuple[str, ...]] = {
    "app.services.resume_refinement.session_lifecycle_service": ("start_session", "retry_preparation"),
}


def module_name(path: Path) -> str:
    parts = list(path.relative_to(BACKEND).with_suffix("").parts)
    if parts[-1] == "__init__":
        parts = parts[:-1]
    return ".".join(parts)


def load_sources() -> dict[str, str]:
    return {module_name(path): path.read_text() for path in sorted(APP.rglob("*.py"))}


def call_name(call: ast.Call) -> str:
    func = call.func
    if isinstance(func, ast.Name):
        return func.id
    return func.attr if isinstance(func, ast.Attribute) else ""


# --- import graph ------------------------------------------------------------------------------


def _imported_names(tree: ast.AST) -> set[str]:
    names: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0:
            base = node.module or ""
            names.add(base)
            names.update(f"{base}.{alias.name}" for alias in node.names)
    return names


def import_graph(sources: dict[str, str]) -> dict[str, set[str]]:
    """module -> the app modules it imports (an SDK import is kept as the name ``anthropic``)."""
    graph: dict[str, set[str]] = {}
    for module, source in sources.items():
        found = _imported_names(ast.parse(source))
        graph[module] = {n for n in found if n in sources or n.split(".")[0] == "anthropic"}
    return graph


def sdk_importers(graph: dict[str, set[str]]) -> set[str]:
    return {m for m, imported in graph.items() if any(n.split(".")[0] == "anthropic" for n in imported)}


def _imports_shared_client(tree: ast.AST) -> bool:
    """A name or module of the shared Claude clients, in any import form (``import x as y``, ``*``, ...)."""
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            if any(
                a.name in SHARED_CLIENT_MODULES or a.name == "platform_shared.extraction" and a.asname
                for a in node.names
            ):
                return True
        elif isinstance(node, ast.ImportFrom) and node.level == 0:
            module = node.module or ""
            if module in SHARED_CLIENT_MODULES:
                return True
            if module == "platform_shared" and any(a.name in {"extraction", "*"} for a in node.names):
                return True
            if module.startswith("platform_shared.extraction") and any(
                a.name in SHARED_CLIENT_NAMES or a.name == "*" or f"{module}.{a.name}" in SHARED_CLIENT_MODULES
                for a in node.names
            ):
                return True
    return False


def shared_client_importers(sources: dict[str, str]) -> list[str]:
    return [m for m, src in sorted(sources.items()) if _imports_shared_client(ast.parse(src))]


def unreviewed_paths(sources: dict[str, str], boundaries: dict[str, Guard], internal: set[str]) -> list[str]:
    """Modules that reach Claude and are neither a guard boundary nor a listed internal service."""
    graph = import_graph(sources)
    found: list[str] = []
    for seed in sorted(sdk_importers(graph) - SDK_SEEDS):
        found.append(f"{seed} imports the Anthropic SDK directly")
    for importer in shared_client_importers(sources):
        if importer not in SDK_SEEDS:
            found.append(f"{importer} imports a shared package Claude client directly")
    reached = set(SDK_SEEDS)
    frontier = set(SDK_SEEDS)
    while frontier:
        importers = {m for m, imported in graph.items() if imported & frontier and m not in reached}
        reached |= importers
        frontier = set()
        for module in sorted(importers):
            if module in boundaries:
                continue  # a guarded entry point: the walk stops here
            if module in internal:
                frontier.add(module)
            else:
                found.append(f"{module} reaches Claude through an import and is not in BOUNDARIES or INTERNAL")
    found.extend(_unlisted_callers_of_caller_guarded(sources, boundaries, internal))
    return found


def _unlisted_callers_of_caller_guarded(
    sources: dict[str, str], boundaries: dict[str, Guard], internal: set[str],
) -> list[str]:
    """A module outside the lists that loads a function whose guard is its caller's duty."""
    found: list[str] = []
    for target, functions in CALLER_GUARDED.items():
        for module, source in sorted(sources.items()):
            if module == target or module in boundaries or module in internal:
                continue
            for node in ast.walk(ast.parse(source)):
                if isinstance(node, ast.ImportFrom) and node.module == target and any(
                    a.name in functions for a in node.names
                ):
                    found.append(f"{module} imports {target} to call a function its caller must guard")
    return found


# --- touchpoints: every load of a Claude-reaching name -------------------------------------------


@dataclass(frozen=True)
class Touchpoint:
    callee: str
    lineno: int
    node_id: int


ClaudeNames = tuple[dict[str, str], set[str], frozenset[str]]


def type_names(sources: dict[str, str], reach: set[str]) -> frozenset[str]:
    """Classes defined anywhere in the app, minus any name a Claude-reaching module also defines as a function.

    A class named in a signature, ``response_model=`` or an alias (``company_research_service.ResearchRunClaim``,
    re-exported from its own module) is not a way to reach Claude, so it is not a touchpoint. Import a type from
    its own module all the same: the checker only ignores a name that is a class somewhere and no function in a
    Claude-reaching module, and a class instantiated to call Claude would do it through a function it sees.
    """
    classes: set[str] = set()
    functions: set[str] = set()
    for module, source in sources.items():
        for node in ast.parse(source).body:
            if isinstance(node, ast.ClassDef):
                classes.add(node.name)
            elif module in reach and isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                functions.add(node.name)
    return frozenset(classes - functions)


def claude_names(tree: ast.AST, reach: set[str], types: frozenset[str] = frozenset()) -> ClaudeNames:
    """(functions imported from Claude-reaching modules: local -> original, local names of such modules, type names)."""
    functions: dict[str, str] = {}
    modules: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.level == 0:
            for alias in node.names:
                local = alias.asname or alias.name
                if f"{node.module}.{alias.name}" in reach:
                    modules.add(local)
                elif (node.module or "") in reach and alias.name not in types:
                    functions[local] = alias.name
        elif isinstance(node, ast.Import):
            modules.update((a.asname or a.name) for a in node.names if a.name in reach)
    return functions, modules, types


def is_gate_lambda(value: ast.expr) -> bool:
    """Exactly ``lambda: gate_url_fallback(user)``: no ``or`` / ``and``, wrapper, no-op or bare name."""
    if not isinstance(value, ast.Lambda) or value.args.args or value.args.kwonlyargs or value.args.vararg:
        return False
    body = value.body
    return (
        isinstance(body, ast.Call)
        and isinstance(body.func, ast.Name)
        and body.func.id == URL_GATE
        and not body.keywords
        and len(body.args) == 1
        and isinstance(body.args[0], ast.Name)
        and body.args[0].id == "user"
    )


def _gated_by_keyword(call: ast.Call, guard: Guard) -> bool:
    return any(
        call_name(call) == callee and any(k.arg == kw and is_gate_lambda(k.value) for k in call.keywords)
        for callee, kw in guard.keywords
    )


def _touchpoints(
    roots: list[ast.AST], functions: dict[str, str], modules: set[str], types: frozenset[str], guard: Guard,
    *, calls_only: bool = False,
) -> list[Touchpoint]:
    """Every load of a Claude-reaching name under ``roots`` (``calls_only``: only those that are called)."""
    found: list[Touchpoint] = []
    for root in roots:
        nodes = list(ast.walk(root))
        gated = {id(n.func) for n in nodes if isinstance(n, ast.Call) and _gated_by_keyword(n, guard)}
        called = {id(n.func) for n in nodes if isinstance(n, ast.Call)}
        consumed: set[int] = set()
        for node in nodes:
            if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id in modules:
                consumed.add(id(node.value))
                if node.attr not in types and id(node) not in gated and (not calls_only or id(node) in called):
                    found.append(Touchpoint(node.attr, node.lineno, id(node)))
        for node in nodes:
            if not isinstance(node, ast.Name) or not isinstance(node.ctx, ast.Load) or id(node) in consumed:
                continue
            if calls_only and id(node) not in called:
                continue
            if node.id in functions and id(node) not in gated:
                found.append(Touchpoint(functions[node.id], node.lineno, id(node)))
            elif node.id in modules and not calls_only:
                found.append(Touchpoint("*", node.lineno, id(node)))  # a bare module: aliased, passed around
    return found


# --- statements ----------------------------------------------------------------------------------


def _header_nodes(stmt: ast.stmt) -> list[ast.AST]:
    """The expressions a statement evaluates itself, not the blocks it holds."""
    if isinstance(stmt, (ast.If, ast.While)):
        return [stmt.test]
    if isinstance(stmt, (ast.For, ast.AsyncFor)):
        return [stmt.iter]
    if isinstance(stmt, (ast.With, ast.AsyncWith)):
        return [item.context_expr for item in stmt.items]
    if isinstance(stmt, ast.Match):
        return [stmt.subject]
    if isinstance(stmt, (ast.FunctionDef, ast.AsyncFunctionDef)):
        return _definition_time_nodes(stmt)
    if isinstance(stmt, ast.ClassDef):
        return [*stmt.decorator_list, *stmt.bases, *(k.value for k in stmt.keywords)]
    if isinstance(stmt, ast.Try):
        return []  # its handler types are read by ``_handler_type_nodes``
    if isinstance(stmt, ast.AnnAssign):
        return [n for n in (stmt.target, stmt.value) if n is not None]
    return [stmt]


def _definition_time_nodes(func: ast.FunctionDef | ast.AsyncFunctionDef) -> list[ast.AST]:
    """What a ``def`` evaluates when it is defined: decorators, defaults and annotations."""
    args = func.args
    every_arg = [*args.posonlyargs, *args.args, *args.kwonlyargs, *(a for a in (args.vararg, args.kwarg) if a)]
    annotations = [a.annotation for a in every_arg if a.annotation is not None]
    returns = [func.returns] if func.returns is not None else []
    defaults = [*args.defaults, *(d for d in args.kw_defaults if d is not None)]
    return [*func.decorator_list, *defaults, *annotations, *returns]


def _handler_type_nodes(stmt: ast.stmt) -> list[ast.AST]:
    """The ``except (...)`` type expressions: naming a class loads nothing that runs, a call in one does."""
    if isinstance(stmt, ast.Try):
        return [h.type for h in stmt.handlers if h.type is not None]
    return []


def _sub_blocks(stmt: ast.stmt) -> list[list[ast.stmt]]:
    if isinstance(stmt, (ast.If, ast.For, ast.AsyncFor, ast.While)):
        return [stmt.body, stmt.orelse]
    if isinstance(stmt, (ast.With, ast.AsyncWith)):
        return [stmt.body]
    if isinstance(stmt, ast.Try):
        return [stmt.body, *(h.body for h in stmt.handlers), stmt.orelse, stmt.finalbody]
    if isinstance(stmt, ast.Match):
        return [case.body for case in stmt.cases]
    if isinstance(stmt, ast.ClassDef):
        return [stmt.body]
    return []


def _minted_name(stmt: ast.stmt | None, clean: Callable[[ast.Call], bool]) -> tuple[str, str] | None:
    """(variable, minter) for ``variable = await minter(...)`` with clean arguments."""
    if not isinstance(stmt, ast.Assign) or len(stmt.targets) != 1 or not isinstance(stmt.targets[0], ast.Name):
        return None
    if not isinstance(stmt.value, ast.Await) or not isinstance(stmt.value.value, ast.Call):
        return None
    call = stmt.value.value
    if call_name(call) not in MINTERS or not clean(call):
        return None
    return stmt.targets[0].id, call_name(call)


def _is_none_check_that_stops(stmt: ast.stmt, variable: str) -> bool:
    """``if variable is None:`` with no ``else``, whose body ends by leaving the block."""
    if not isinstance(stmt, ast.If) or stmt.orelse or not stmt.body:
        return False
    test = stmt.test
    return (
        isinstance(test, ast.Compare)
        and isinstance(test.left, ast.Name)
        and test.left.id == variable
        and len(test.ops) == 1
        and isinstance(test.ops[0], ast.Is)
        and isinstance(test.comparators[0], ast.Constant)
        and test.comparators[0].value is None
        and isinstance(stmt.body[-1], (ast.Return, ast.Raise, ast.Break, ast.Continue))
    )


def _guard_statement(
    stmt: ast.stmt, previous: ast.stmt | None, claude: ClaudeNames, guard: Guard,
) -> str | None:
    """The guard a statement establishes, if it is one of the two accepted shapes."""
    functions, modules, types = claude

    def clean(call: ast.Call) -> bool:
        return not _touchpoints([*call.args, *(k.value for k in call.keywords)], functions, modules, types, guard)

    if isinstance(stmt, (ast.Expr, ast.Assign, ast.AnnAssign)):
        value = stmt.value
        if isinstance(value, ast.Await):
            value = value.value
            awaited = True
        else:
            awaited = False
        if isinstance(value, ast.Call) and clean(value):
            name = call_name(value)
            if (name in RAISING_AWAITED and awaited) or (name in RAISING_SYNC and not awaited):
                return name
        return None
    minted = _minted_name(previous, clean)
    if minted is not None and _is_none_check_that_stops(stmt, minted[0]):
        return minted[1]
    return None


def _unguarded(
    block: list[ast.stmt], established: set[str], claude: ClaudeNames,
    guard: Guard, allowed: tuple[str, ...],
) -> list[Touchpoint]:
    functions, modules, types = claude
    found: list[Touchpoint] = []
    established = set(established)
    previous: ast.stmt | None = None
    for stmt in block:
        points = _touchpoints(_header_nodes(stmt), functions, modules, types, guard)
        points += _touchpoints(_handler_type_nodes(stmt), functions, modules, types, guard, calls_only=True)
        for point in points:
            required = set(guard.required.get(point.callee, guard.calls))
            if point.callee not in allowed and not (established & required):
                found.append(point)
        for inner in _sub_blocks(stmt):
            found.extend(_unguarded(inner, established, claude, guard, allowed))
        name = _guard_statement(stmt, previous, claude, guard)
        if name is not None:
            established.add(name)
        previous = stmt
    return found


def missing_guards(
    sources: dict[str, str], boundaries: dict[str, Guard], internal: set[str],
) -> list[str]:
    """Boundary functions that reach Claude without a dominating guard statement."""
    reach = SDK_SEEDS | internal
    types = type_names(sources, reach)
    missing: list[str] = []
    for module, guard in boundaries.items():
        tree = ast.parse(sources[module])
        claude = claude_names(tree, reach, types)
        calls = [n for n in ast.walk(tree) if isinstance(n, ast.Call)]
        called = {call_name(c) for c in calls}
        for name in guard.calls:
            if name not in called:
                missing.append(f"{module} never calls {name}()")
        for callee, keyword in guard.keywords:
            if not any(call_name(c) == callee and _gated_by_keyword(c, guard) for c in calls):
                missing.append(
                    f"{module} calls {callee}() without {keyword}=lambda: {URL_GATE}(user)",
                )
        functions_in_module = [n for n in ast.walk(tree) if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))]
        analysed = {id(n) for f in functions_in_module for stmt in f.body for n in ast.walk(stmt)}
        for point in _touchpoints([tree], *claude, guard):
            if point.node_id not in analysed:
                missing.append(
                    f"{module}: {point.callee} is loaded outside any function body on line {point.lineno} "
                    "(a decorator, default, annotation, module-level alias or class attribute), where no guard can dominate it",
                )
        for func in functions_in_module:
            allowed = guard.exempt.get(func.name, ())
            for point in _unguarded(func.body, set(), claude, guard, allowed):
                needs = " or ".join(guard.required.get(point.callee, guard.calls))
                missing.append(
                    f"{module}.{func.name}() reaches Claude through {point.callee} on line {point.lineno} "
                    f"with no dominating {needs}",
                )
    return missing
