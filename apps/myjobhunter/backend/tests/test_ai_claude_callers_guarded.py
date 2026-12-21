"""Every module that reaches Claude, directly or through an import chain, sits behind an AI guard.

The import graph of ``app/`` is built from the AST (every ``import`` and ``from ... import`` form,
inside functions too). Starting from the one module that imports the Anthropic SDK, the importers
are walked outward:

- a GUARD BOUNDARY (a route, a worker, a background job) must guard EACH FUNCTION that calls into a
  Claude-reaching module: a guard call (``enforce_ai_quota`` / ``require_ai_features`` /
  ``ai_enabled_for_user_id``) that always runs (not inside an ``if`` / loop / handler body) on an
  earlier line than the first such call, or the same guard as a decorator / ``Depends(...)``. A URL
  reader is instead guarded by passing ``before_claude`` / ``before_url_claude`` as a lambda that
  calls ``gate_url_fallback``. A function that does not reach Claude is listed in ``Guard.exempt``
  with the reason;
- an INTERNAL module (a service below a boundary) is expected and the walk goes on through it;
- anything else that reaches Claude, or imports a shared package Claude client directly, is a new,
  unreviewed path and fails the test.

A new route that imports a Claude-reaching service therefore fails until it is added here with its
guard. The last tests prove the checker itself fails on a rogue importer and on a missing guard.
"""
from __future__ import annotations

import ast
import re
from dataclasses import dataclass, field
from pathlib import Path

import pytest

_BACKEND = Path(__file__).resolve().parents[1]
_APP = _BACKEND / "app"

SDK_SEEDS = {"app.services.extraction.claude_service"}

# The shared package's own Claude clients: only the seed above may import them.
SHARED_CLIENT_NAMES = {"ExtractionService", "ResearchService", "create_with_backoff", "stream_with_backoff"}
SHARED_CLIENT_MODULES = {
    "platform_shared.extraction.service",
    "platform_shared.extraction.research",
    "platform_shared.extraction.backoff",
}
URL_GATE = "gate_url_fallback"


@dataclass(frozen=True)
class Guard:
    """What a boundary module must contain at a call site."""

    calls: tuple[str, ...] = ()
    # (callee, keyword): a call to ``callee`` passes ``keyword`` as a lambda that calls ``URL_GATE``.
    keywords: tuple[tuple[str, str], ...] = ()
    # function name -> why it needs no guard of its own (it never reaches Claude, or its caller guards it).
    exempt: dict[str, str] = field(default_factory=dict)


BOUNDARIES: dict[str, Guard] = {
    "app.api.applications": Guard(calls=("enforce_ai_quota",), keywords=(("extract_from_url", "before_claude"),)),
    "app.api.job_analysis": Guard(
        calls=("enforce_ai_quota",),
        keywords=(("analyze", "before_url_claude"),),
        exempt={
            "get_job_analysis": "reads a stored analysis",
            "apply_from_analysis": "copies a stored analysis onto an application",
        },
    ),
    "app.api.companies": Guard(
        calls=("require_ai_features",), exempt={"get_company_research": "reads the stored research"},
    ),
    "app.api.people": Guard(calls=("enforce_ai_quota",)),
    "app.api.resume_refinement": Guard(
        calls=("require_ai_features", "enforce_ai_quota"),
        exempt={
            "get_session": "reads the session",
            "complete_session": "renders the stored draft, no Claude call",
            "export_session": "reads the session",
        },
    ),
    "app.services.resume_refinement.session_lifecycle_service": Guard(
        calls=("ai_enabled_for_user_id",),
        exempt={
            "start_session": "creates the row; the route charges before calling it and prepare_session checks access",
            "retry_preparation": "re-queues the row; the route charges and prepare_session checks access",
            "complete_session": "no Claude call",
        },
    ),
    "app.services.discovery.discovery_score_service": Guard(calls=("ai_enabled_for_user_id",)),
    "app.workers.resume_parser_worker": Guard(calls=("ai_enabled_for_user_id",)),
}

# Services below a boundary: reached only through the routes and jobs above.
INTERNAL = {
    "app.services.extraction.claude_service",
    "app.services.extraction.jd_url_extractor",
    "app.services.extraction.jd_url_parser",
    "app.services.application.jd_parsing_service",
    "app.services.company.company_research_service",
    "app.services.people.outreach_draft_service",
    "app.services.job_analysis.extracted_jd_text",
    "app.services.job_analysis.job_analysis_service",
    "app.services.resume_refinement.critique_service",
    "app.services.resume_refinement.rewrite_service",
    "app.services.resume_refinement.session_helpers",
    "app.services.resume_refinement.session_service",
    "app.services.resume_refinement.session_turn_answer",
    "app.services.resume_refinement.session_turn_service",
}


def _module_name(path: Path) -> str:
    parts = list(path.relative_to(_BACKEND).with_suffix("").parts)
    if parts[-1] == "__init__":
        parts = parts[:-1]
    return ".".join(parts)


def load_sources() -> dict[str, str]:
    return {_module_name(path): path.read_text() for path in sorted(_APP.rglob("*.py"))}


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


def unreviewed_paths(sources: dict[str, str]) -> list[str]:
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
            if module in BOUNDARIES:
                continue  # a guarded entry point: the walk stops here
            if module in INTERNAL:
                frontier.add(module)
            else:
                found.append(f"{module} reaches Claude through an import and is not in BOUNDARIES or INTERNAL")
    return found


def _call_name(call: ast.Call) -> str:
    func = call.func
    if isinstance(func, ast.Name):
        return func.id
    return func.attr if isinstance(func, ast.Attribute) else ""


def _imports_shared_client(tree: ast.AST) -> bool:
    for node in ast.walk(tree):
        if isinstance(node, ast.Import) and any(a.name in SHARED_CLIENT_MODULES for a in node.names):
            return True
        if isinstance(node, ast.ImportFrom) and node.level == 0:
            module = node.module or ""
            if module in SHARED_CLIENT_MODULES:
                return True
            if module.startswith("platform_shared.extraction") and any(
                a.name in SHARED_CLIENT_NAMES or f"{module}.{a.name}" in SHARED_CLIENT_MODULES
                for a in node.names
            ):
                return True
    return False


def shared_client_importers(sources: dict[str, str]) -> list[str]:
    return [m for m, src in sorted(sources.items()) if _imports_shared_client(ast.parse(src))]


def _claude_names(tree: ast.AST, reach: set[str]) -> dict[str, str]:
    """Local names (functions or modules) the file imported from a Claude-reaching module."""
    local: dict[str, str] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom) and node.level == 0:
            for alias in node.names:
                if (node.module or "") in reach or f"{node.module}.{alias.name}" in reach:
                    local[alias.asname or alias.name] = alias.name
        elif isinstance(node, ast.Import):
            local.update({(a.asname or a.name): a.name for a in node.names if a.name in reach})
    return local


def _own_nodes(root: ast.AST) -> list[ast.AST]:
    """``root``'s nodes without descending into nested functions (they are checked on their own)."""
    out: list[ast.AST] = []
    stack = list(ast.iter_child_nodes(root))
    while stack:
        node = stack.pop()
        out.append(node)
        if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            stack.extend(ast.iter_child_nodes(node))
    return out


def _claude_calls(func: ast.AST, local: dict[str, str]) -> list[ast.Call]:
    found: list[ast.Call] = []
    for node in _own_nodes(func):
        if not isinstance(node, ast.Call):
            continue
        target = node.func
        if isinstance(target, ast.Name) and target.id in local:
            found.append(node)
        elif isinstance(target, ast.Attribute) and isinstance(target.value, ast.Name) and target.value.id in local:
            found.append(node)
    return found


def _always_run_calls(statements: list[ast.stmt]) -> list[ast.Call]:
    """Calls that run on every path through ``statements``: not under an if/loop/handler body.

    A ``try`` body and a ``with`` body count; the test of an ``if`` or loop counts (it is always
    evaluated); lambdas and nested functions do not (they may never run).
    """
    calls: list[ast.Call] = []

    def collect(node: ast.AST) -> None:
        if isinstance(node, (ast.Lambda, ast.FunctionDef, ast.AsyncFunctionDef)):
            return
        if isinstance(node, ast.Call):
            calls.append(node)
        for child in ast.iter_child_nodes(node):
            collect(child)

    for stmt in statements:
        if isinstance(stmt, ast.If):
            collect(stmt.test)
        elif isinstance(stmt, (ast.For, ast.AsyncFor)):
            collect(stmt.iter)
        elif isinstance(stmt, ast.While):
            collect(stmt.test)
        elif isinstance(stmt, ast.Try):
            calls.extend(_always_run_calls(stmt.body))
        elif isinstance(stmt, (ast.With, ast.AsyncWith)):
            for item in stmt.items:
                collect(item.context_expr)
            calls.extend(_always_run_calls(stmt.body))
        elif isinstance(stmt, (ast.Match, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            continue
        else:
            collect(stmt)
    return calls


def _declares_guard(func: ast.FunctionDef | ast.AsyncFunctionDef, names: tuple[str, ...]) -> bool:
    """The guard as a decorator or a ``Depends(...)`` default (how a route may be guarded by wiring)."""
    parts: list[ast.AST] = list(func.decorator_list) + list(func.args.defaults)
    parts += [d for d in func.args.kw_defaults if d is not None]
    return any(
        (isinstance(n, ast.Name) and n.id in names) or (isinstance(n, ast.Attribute) and n.attr in names)
        for part in parts
        for n in ast.walk(part)
    )


def _is_gate_lambda(value: ast.expr) -> bool:
    """``lambda: gate_url_fallback(...)``: a no-op or a bare name does not gate the URL fallback."""
    return isinstance(value, ast.Lambda) and any(
        isinstance(n, ast.Call) and _call_name(n) == URL_GATE for n in ast.walk(value.body)
    )


def _gated_by_keyword(call: ast.Call, guard: Guard) -> bool:
    return any(
        _call_name(call) == callee and any(k.arg == kw and _is_gate_lambda(k.value) for k in call.keywords)
        for callee, kw in guard.keywords
    )


def missing_guards(sources: dict[str, str]) -> list[str]:
    """Boundary functions that reach Claude without a guard running first (an import alone is not one)."""
    reach = SDK_SEEDS | INTERNAL
    missing: list[str] = []
    for module, guard in BOUNDARIES.items():
        tree = ast.parse(sources[module])
        local = _claude_names(tree, reach)
        all_calls = [n for n in ast.walk(tree) if isinstance(n, ast.Call)]
        called = {_call_name(c) for c in all_calls}
        for name in guard.calls:
            if name not in called:
                missing.append(f"{module} never calls {name}()")
        for callee, keyword in guard.keywords:
            if not any(_call_name(c) == callee and _gated_by_keyword(c, guard) for c in all_calls):
                missing.append(f"{module} calls {callee}() without {keyword}= a lambda calling {URL_GATE}()")
        for func in ast.walk(tree):
            if not isinstance(func, (ast.FunctionDef, ast.AsyncFunctionDef)) or func.name in guard.exempt:
                continue
            claude = _claude_calls(func, local)
            if not claude or _declares_guard(func, guard.calls):
                continue
            ungated = [c for c in claude if not _gated_by_keyword(c, guard)]
            first = min((c.lineno for c in ungated), default=None)
            if first is None:
                continue
            guards = [c.lineno for c in _always_run_calls(func.body) if _call_name(c) in guard.calls]
            if not any(line < first for line in guards):
                missing.append(f"{module}.{func.name}() reaches Claude on line {first} with no guard running before it")
    return missing


def test_no_module_reaches_claude_without_being_reviewed() -> None:
    assert unreviewed_paths(load_sources()) == []


def test_every_boundary_carries_its_guard_at_a_call_site() -> None:
    assert missing_guards(load_sources()) == []


def test_the_lists_name_only_modules_that_exist() -> None:
    sources = load_sources()
    assert set(BOUNDARIES) <= set(sources)
    assert INTERNAL <= set(sources)


# --- the checker itself must fail on a bypass --------------------------------


def test_a_new_route_importing_a_claude_service_is_flagged() -> None:
    sources = load_sources()
    sources["app.api.rogue"] = "from app.services.job_analysis import job_analysis_service\n"
    assert any(line.startswith("app.api.rogue ") for line in unreviewed_paths(sources))


@pytest.mark.parametrize(
    "rogue_import",
    [
        "import app.services.extraction.claude_service",
        "from app.services.extraction import claude_service",
        "from app.services.extraction.claude_service import (\n    call_claude,\n    call_claude_with_meta,\n)",
        "from app.services.extraction.jd_url_extractor import extract_from_url, JDFetchError",
        "def f():\n    from app.services.resume_refinement import rewrite_service\n",
    ],
)
def test_every_import_form_is_seen(rogue_import: str) -> None:
    sources = load_sources()
    sources["app.api.rogue"] = rogue_import + "\n"
    assert any(line.startswith("app.api.rogue ") for line in unreviewed_paths(sources))


def test_a_second_module_importing_the_sdk_is_flagged() -> None:
    sources = load_sources()
    sources["app.services.rogue_client"] = "import anthropic\n"
    assert any("imports the Anthropic SDK directly" in line for line in unreviewed_paths(sources))


def test_a_boundary_that_drops_its_guard_call_is_flagged() -> None:
    sources = load_sources()
    sources["app.api.people"] = sources["app.api.people"].replace("enforce_ai_quota(", "noop_gate(")
    assert "app.api.people never calls enforce_ai_quota()" in missing_guards(sources)


def test_a_url_reader_called_without_its_required_gate_is_flagged() -> None:
    sources = load_sources()
    sources["app.api.job_analysis"] = sources["app.api.job_analysis"].replace("before_url_claude=", "other=")
    assert any(
        line.startswith("app.api.job_analysis calls analyze() without before_url_claude=")
        for line in missing_guards(sources)
    )


@pytest.mark.parametrize(
    ("module", "callee"),
    [("app.api.applications", "extract_from_url"), ("app.api.job_analysis", "analyze")],
)
@pytest.mark.parametrize("noop", ["lambda: None", "_noop", "lambda: _noop(user)"])
def test_a_url_reader_gated_by_a_no_op_is_flagged(module: str, callee: str, noop: str) -> None:
    sources = load_sources()
    sources[module] = re.sub(
        r"(before_(?:url_)?claude)=lambda: gate_url_fallback\(user\)", rf"\1={noop}", sources[module],
    )
    assert sources[module] != load_sources()[module]
    assert any(line.startswith(f"{module} calls {callee}() without") for line in missing_guards(sources))


# A route added beside the guarded ones, calling a Claude service with no guard of its own.
_ROGUE_ROUTE = """
@router.post("/sessions/{{session_id}}/rogue")
async def rogue(session_id, db, user):
{body}
"""


def _with_route(sources: dict[str, str], module: str, body: str) -> dict[str, str]:
    sources[module] += _ROGUE_ROUTE.format(body=body)
    return sources


def test_a_new_unguarded_route_in_a_boundary_module_is_flagged() -> None:
    sources = _with_route(load_sources(), "app.api.resume_refinement", "    return await session_service.request_alternative(db, session_id, user.id)")
    assert any(line.startswith("app.api.resume_refinement.rogue()") for line in missing_guards(sources))


def test_a_guard_after_the_claude_call_is_flagged() -> None:
    body = (
        "    out = await session_service.request_alternative(db, session_id, user.id)\n"
        "    require_ai_features(user)\n"
        "    return out"
    )
    sources = _with_route(load_sources(), "app.api.resume_refinement", body)
    assert any(line.startswith("app.api.resume_refinement.rogue()") for line in missing_guards(sources))


@pytest.mark.parametrize("branch", ["if user:", "for _ in range(1):", "while False:"])
def test_a_guard_in_a_branch_that_may_not_run_is_flagged(branch: str) -> None:
    body = (
        f"    {branch}\n"
        "        require_ai_features(user)\n"
        "    return await session_service.request_alternative(db, session_id, user.id)"
    )
    sources = _with_route(load_sources(), "app.api.resume_refinement", body)
    assert any(line.startswith("app.api.resume_refinement.rogue()") for line in missing_guards(sources))


def test_a_guard_called_first_clears_a_new_route() -> None:
    body = "    require_ai_features(user)\n    return await session_service.request_alternative(db, session_id, user.id)"
    sources = _with_route(load_sources(), "app.api.resume_refinement", body)
    assert not any(".rogue()" in line for line in missing_guards(sources))


def test_a_guard_declared_by_depends_clears_a_new_route() -> None:
    sources = load_sources()
    sources["app.api.resume_refinement"] += (
        "\nasync def rogue(db, user=Depends(require_ai_features)):\n"
        "    return await session_service.request_alternative(db, 1, user.id)\n"
    )
    assert not any(".rogue()" in line for line in missing_guards(sources))


def test_an_unguarded_sibling_function_in_a_service_boundary_is_flagged() -> None:
    sources = load_sources()
    sources["app.services.discovery.discovery_score_service"] += (
        "\nasync def score_another(user_id):\n    return await score_discovered_job(user_id)\n"
    )
    assert any(
        line.startswith("app.services.discovery.discovery_score_service.score_another()")
        for line in missing_guards(sources)
    )


@pytest.mark.parametrize(
    "rogue_import",
    [
        "from platform_shared.extraction import ExtractionService",
        "from platform_shared.extraction import ResearchService as R",
        "from platform_shared.extraction import create_with_backoff",
        "from platform_shared.extraction.backoff import stream_with_backoff",
        "from platform_shared.extraction import service",
        "import platform_shared.extraction.research",
    ],
)
def test_a_module_importing_a_shared_claude_client_is_flagged(rogue_import: str) -> None:
    sources = load_sources()
    sources["app.services.rogue_shared"] = rogue_import + "\n"
    assert any(
        line.startswith("app.services.rogue_shared imports a shared package Claude client")
        for line in unreviewed_paths(sources)
    )


def test_importing_the_shared_error_types_is_not_a_claude_client() -> None:
    sources = load_sources()
    sources["app.services.rogue_shared"] = "from platform_shared.extraction import ExtractionError, is_transient_failure\n"
    assert not any(line.startswith("app.services.rogue_shared") for line in unreviewed_paths(sources))


def test_the_app_has_no_relative_imports_or_dynamic_imports() -> None:
    """The graph reads absolute static imports; these two forms would hide a path from it."""
    offenders: list[str] = []
    for module, source in load_sources().items():
        for node in ast.walk(ast.parse(source)):
            if isinstance(node, ast.ImportFrom) and node.level > 0:
                offenders.append(f"{module} has a relative import")
            if isinstance(node, ast.Call) and _call_name(node) in {"import_module", "__import__"}:
                offenders.append(f"{module} imports dynamically")
    assert offenders == []


def test_importing_the_guard_without_calling_it_is_not_enough() -> None:
    sources = load_sources()
    sources["app.api.companies"] = "from app.api.ai_quota_guard import require_ai_features\n" + sources[
        "app.api.companies"
    ].replace("require_ai_features(", "unguarded(")
    assert "app.api.companies never calls require_ai_features()" in missing_guards(sources)
