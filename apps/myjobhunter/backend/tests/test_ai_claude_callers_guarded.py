"""Every module that reaches Claude, directly or through an import chain, sits behind an AI guard.

The import graph of ``app/`` is built from the AST (every ``import`` and ``from ... import`` form,
inside functions too). Starting from the one module that imports the Anthropic SDK, the importers
are walked outward:

- a GUARD BOUNDARY (a route, a worker, a background job) must carry its guard at the call site: a
  call to ``enforce_ai_quota`` / ``require_ai_features`` / ``ai_enabled_for_user_id``, and the
  required ``before_claude`` / ``before_url_claude`` argument where it calls a URL reader;
- an INTERNAL module (a service below a boundary) is expected and the walk goes on through it;
- anything else that reaches Claude is a new, unreviewed path and fails the test.

A new route that imports a Claude-reaching service therefore fails until it is added here with its
guard. The last tests prove the checker itself fails on a rogue importer and on a missing guard.
"""
from __future__ import annotations

import ast
from dataclasses import dataclass
from pathlib import Path

import pytest

_BACKEND = Path(__file__).resolve().parents[1]
_APP = _BACKEND / "app"

SDK_SEEDS = {"app.services.extraction.claude_service"}


@dataclass(frozen=True)
class Guard:
    """What a boundary module must contain at a call site."""

    calls: tuple[str, ...] = ()
    # (callee, keyword): some call to ``callee`` passes ``keyword``.
    keywords: tuple[tuple[str, str], ...] = ()


BOUNDARIES: dict[str, Guard] = {
    "app.api.applications": Guard(calls=("enforce_ai_quota",), keywords=(("extract_from_url", "before_claude"),)),
    "app.api.job_analysis": Guard(calls=("enforce_ai_quota",), keywords=(("analyze", "before_url_claude"),)),
    "app.api.companies": Guard(calls=("require_ai_features",)),
    "app.api.people": Guard(calls=("enforce_ai_quota",)),
    "app.api.resume_refinement": Guard(calls=("require_ai_features", "enforce_ai_quota")),
    "app.services.resume_refinement.session_lifecycle_service": Guard(calls=("ai_enabled_for_user_id",)),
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


def missing_guards(sources: dict[str, str]) -> list[str]:
    """Boundaries whose source lacks the guard at a call site (an import alone does not count)."""
    missing: list[str] = []
    for module, guard in BOUNDARIES.items():
        calls = [n for n in ast.walk(ast.parse(sources[module])) if isinstance(n, ast.Call)]
        called = {_call_name(c) for c in calls}
        for name in guard.calls:
            if name not in called:
                missing.append(f"{module} never calls {name}()")
        for callee, keyword in guard.keywords:
            if not any(_call_name(c) == callee and any(k.arg == keyword for k in c.keywords) for c in calls):
                missing.append(f"{module} calls {callee}() without {keyword}=")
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
    assert "app.api.job_analysis calls analyze() without before_url_claude=" in missing_guards(sources)


def test_importing_the_guard_without_calling_it_is_not_enough() -> None:
    sources = load_sources()
    sources["app.api.companies"] = "from app.api.ai_quota_guard import require_ai_features\n" + sources[
        "app.api.companies"
    ].replace("require_ai_features(", "unguarded(")
    assert "app.api.companies never calls require_ai_features()" in missing_guards(sources)
