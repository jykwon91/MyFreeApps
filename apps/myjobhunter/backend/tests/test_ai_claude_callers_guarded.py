"""Every module that reaches Claude, directly or through an import chain, sits behind an AI guard.

The checker is ``tests/ai_guard_checker.py`` (read its docstring for the rules and the two accepted
guard shapes). This file lists the boundaries and internal services, runs the checker over ``app/``,
and proves it fails on each bypass: a new route, a guard after the call, in a branch or a swallowing
``try``, an un-awaited or ignored guard, a guard around the Claude call, a loaded-not-called service,
and the other ways a call can slip past.
"""
from __future__ import annotations

import ast
import re

import pytest

from tests.ai_guard_checker import (
    BACKEND,
    Guard,
    call_name,
    load_sources,
    missing_guards,
    unreviewed_paths,
)

BOUNDARIES: dict[str, Guard] = {
    "app.api.applications": Guard(calls=("enforce_ai_quota",), keywords=(("extract_from_url", "before_claude"),)),
    "app.api.job_analysis": Guard(
        calls=("enforce_ai_quota",),
        keywords=(("analyze", "before_url_claude"),),
        exempt={
            "get_job_analysis": ("get_analysis",),  # reads a stored analysis
            "apply_from_analysis": ("apply_to_application",),  # copies a stored analysis onto an application
        },
    ),
    "app.api.companies": Guard(
        calls=("require_ai_features",),
        required={"run_claimed_research": ("enforce_ai_quota",)},
        exempt={"get_company_research": ("get_research",)},  # reads the stored research
    ),
    "app.api.people": Guard(calls=("enforce_ai_quota",)),
    "app.api.resume_refinement": Guard(
        calls=("require_ai_features", "enforce_ai_quota"),
        # Starting or re-queuing a preparation is a charge, not just an access check.
        required={"start_session": ("enforce_ai_quota",), "retry_preparation": ("enforce_ai_quota",)},
        exempt={
            "get_session": ("get_session_state",),
            "complete_session": ("complete_session",),  # renders the stored draft, no Claude call
            "export_session": ("get_session_state",),
        },
    ),
    "app.services.resume_refinement.session_lifecycle_service": Guard(
        calls=("background_allowance",),
        exempt={
            # The route charges before calling these; prepare_session checks access again.
            "start_session": ("_with_turns",),
            "retry_preparation": ("_with_turns",),
            "complete_session": ("_load_active", "_with_turns"),  # no Claude call
        },
    ),
    "app.services.discovery.discovery_score_service": Guard(
        calls=("ai_allowed_for_user_id", "reserve_discovery_posting"),
        required={"score_discovered_job": ("reserve_discovery_posting",)},
    ),
    "app.workers.resume_parser_worker": Guard(calls=("background_allowance",)),
}

# Services below a boundary: reached only through the routes and jobs above.
INTERNAL = {
    "app.services.extraction.claude_service",
    "app.services.extraction.jd_url_extractor",
    "app.services.extraction.jd_url_parser",
    "app.services.application.jd_parsing_service",
    "app.services.company.company_research_service",
    "app.services.people.outreach_draft_service",
    "app.services.job_analysis.extracted_jd_facts",
    "app.services.job_analysis.extracted_jd_text",
    "app.services.job_analysis.job_analysis_service",
    "app.services.resume_refinement.critique_service",
    "app.services.resume_refinement.rewrite_service",
    "app.services.resume_refinement.session_helpers",
    "app.services.resume_refinement.session_service",
    "app.services.resume_refinement.session_turn_answer",
    "app.services.resume_refinement.session_turn_service",
}


def paths(sources: dict[str, str]) -> list[str]:
    return unreviewed_paths(sources, BOUNDARIES, INTERNAL)


def guards(sources: dict[str, str]) -> list[str]:
    return missing_guards(sources, BOUNDARIES, INTERNAL)


def test_no_module_reaches_claude_without_being_reviewed() -> None:
    assert paths(load_sources()) == []


def test_every_boundary_guards_every_function_that_reaches_claude() -> None:
    assert guards(load_sources()) == []


def test_the_lists_name_only_modules_that_exist() -> None:
    sources = load_sources()
    assert set(BOUNDARIES) <= set(sources)
    assert INTERNAL <= set(sources)


# --- the checker itself must fail on a bypass --------------------------------


def test_a_new_route_importing_a_claude_service_is_flagged() -> None:
    sources = load_sources()
    sources["app.api.rogue"] = "from app.services.job_analysis import job_analysis_service\n"
    assert any(line.startswith("app.api.rogue ") for line in paths(sources))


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
    assert any(line.startswith("app.api.rogue ") for line in paths(sources))


def test_a_second_module_importing_the_sdk_is_flagged() -> None:
    sources = load_sources()
    sources["app.services.rogue_client"] = "import anthropic\n"
    assert any("imports the Anthropic SDK directly" in line for line in paths(sources))


def test_a_module_importing_a_caller_guarded_function_is_flagged() -> None:
    sources = load_sources()
    sources["app.api.rogue"] = (
        "from app.services.resume_refinement.session_lifecycle_service import start_session\n"
        "async def go(db, user):\n    return await start_session(db=db, user_id=user.id, source_resume_job_id=1)\n"
    )
    assert any(line.startswith("app.api.rogue imports") for line in paths(sources))


def test_a_boundary_that_drops_its_guard_call_is_flagged() -> None:
    sources = load_sources()
    sources["app.api.people"] = sources["app.api.people"].replace("enforce_ai_quota(", "noop_gate(")
    assert "app.api.people never calls enforce_ai_quota()" in guards(sources)


def test_importing_the_guard_without_calling_it_is_not_enough() -> None:
    sources = load_sources()
    sources["app.api.companies"] = "from app.api.ai_quota_guard import require_ai_features\n" + sources[
        "app.api.companies"
    ].replace("require_ai_features(", "unguarded(")
    assert "app.api.companies never calls require_ai_features()" in guards(sources)


# --- URL readers ---------------------------------------------------------------


def test_a_url_reader_called_without_its_required_gate_is_flagged() -> None:
    sources = load_sources()
    sources["app.api.job_analysis"] = sources["app.api.job_analysis"].replace("before_url_claude=", "other=")
    assert any(line.startswith("app.api.job_analysis calls analyze() without before_url_claude") for line in guards(sources))


@pytest.mark.parametrize(
    ("module", "callee"),
    [("app.api.applications", "extract_from_url"), ("app.api.job_analysis", "analyze")],
)
@pytest.mark.parametrize(
    "gate",
    [
        "lambda: None",
        "_noop",
        "lambda: _noop(user)",
        "lambda: gate_url_fallback(user) or None",
        "lambda: gate_url_fallback(user) if user else None",
        "lambda: wrap(gate_url_fallback(user))",
        "lambda: gate_url_fallback(other)",
        "gate_url_fallback",
    ],
)
def test_a_url_reader_gated_by_anything_but_the_exact_lambda_is_flagged(module: str, callee: str, gate: str) -> None:
    sources = load_sources()
    sources[module] = re.sub(
        r"(before_(?:url_)?claude)=lambda: gate_url_fallback\(user\)", rf"\1={gate}", sources[module],
    )
    assert sources[module] != load_sources()[module]
    assert any(line.startswith(f"{module} calls {callee}() without") for line in guards(sources))


# --- a route added beside the guarded ones -------------------------------------

_CLAUDE_CALL = "session_service.request_alternative(db, session_id, user.id)"


def _with_route(module: str, body: str, *, params: str = "session_id, db, user") -> dict[str, str]:
    sources = load_sources()
    sources[module] += f'\n\n@router.post("/rogue")\nasync def rogue({params}):\n{body}\n'
    return sources


def _flagged(sources: dict[str, str], module: str = "app.api.resume_refinement") -> bool:
    return any(line.startswith(f"{module}.rogue()") for line in guards(sources))


def test_a_new_unguarded_route_in_a_boundary_module_is_flagged() -> None:
    assert _flagged(_with_route("app.api.resume_refinement", f"    return await {_CLAUDE_CALL}"))


@pytest.mark.parametrize(
    "body",
    [
        # after the call
        f"    out = await {_CLAUDE_CALL}\n    require_ai_features(user)\n    return out",
        # in a branch, loop or handler that may not run
        f"    if user:\n        require_ai_features(user)\n    return await {_CLAUDE_CALL}",
        f"    for _ in range(1):\n        require_ai_features(user)\n    return await {_CLAUDE_CALL}",
        f"    while False:\n        require_ai_features(user)\n    return await {_CLAUDE_CALL}",
        # swallowed
        f"    try:\n        require_ai_features(user)\n    except Exception:\n        pass\n    return await {_CLAUDE_CALL}",
        f"    try:\n        pass\n    except Exception:\n        require_ai_features(user)\n    return await {_CLAUDE_CALL}",
        # a coroutine guard that is never awaited
        f"    enforce_ai_quota(user, AiCallKind.TURN)\n    return await {_CLAUDE_CALL}",
        # the guard sitting inside something that need not run it
        f"    with suppress(Exception):\n        require_ai_features(user)\n    return await {_CLAUDE_CALL}",
        f"    [require_ai_features(user) for _ in []]\n    return await {_CLAUDE_CALL}",
        f"    ok = user and require_ai_features(user)\n    return await {_CLAUDE_CALL}",
        f"    ok = require_ai_features(user) if user else None\n    return await {_CLAUDE_CALL}",
        f"    assert require_ai_features(user) is None\n    return await {_CLAUDE_CALL}",
        f"    check = lambda: require_ai_features(user)\n    return await {_CLAUDE_CALL}",
        # the Claude call inside the guard's own argument
        f"    await enforce_ai_quota(user, await {_CLAUDE_CALL})",
        f"    require_ai_features(await {_CLAUDE_CALL})",
    ],
    ids=[
        "after-the-call", "in-if", "in-for", "in-while", "try-except-swallow", "in-except", "missing-await",
        "in-suppress-with", "in-comprehension", "short-circuit", "ternary", "assert", "lambda",
        "claude-in-await-argument", "claude-in-sync-argument",
    ],
)
def test_a_guard_that_does_not_always_run_first_is_flagged(body: str) -> None:
    assert _flagged(_with_route("app.api.resume_refinement", body))


@pytest.mark.parametrize(
    "body",
    [
        f"    require_ai_features(user)\n    return await {_CLAUDE_CALL}",
        f"    charge = await enforce_ai_quota(user, AiCallKind.TURN)\n    return await {_CLAUDE_CALL}",
        f"    if True:\n        require_ai_features(user)\n        return await {_CLAUDE_CALL}",
        f"    try:\n        require_ai_features(user)\n        return await {_CLAUDE_CALL}\n    finally:\n        pass",
    ],
    ids=["sync-guard", "awaited-assigned-guard", "guard-then-call-in-the-same-branch", "guard-then-call-in-try"],
)
def test_a_guard_that_runs_first_clears_a_new_route(body: str) -> None:
    assert not _flagged(_with_route("app.api.resume_refinement", body))


def test_depends_or_a_decorator_is_not_a_guard() -> None:
    sources = load_sources()
    sources["app.api.resume_refinement"] += (
        "\n\nasync def rogue(db, user=Depends(require_ai_features)):\n"
        f"    return await {_CLAUDE_CALL}\n"
    )
    assert _flagged(sources)


@pytest.mark.parametrize(
    "addition",
    [
        "async def typed(db) -> company_research_service.ResearchRunClaim:\n    pass\n",
        "from app.services.company.company_research_service import ResearchRunClaim\n"
        "async def typed(db, claim: ResearchRunClaim):\n    pass\n",
        "Claim = company_research_service.ResearchRunClaim\n",
        '@router.post("/typed", response_model=company_research_service.ResearchRunClaim)\nasync def typed(db):\n    pass\n',
    ],
    ids=["return-annotation", "imported-parameter-annotation", "module-alias", "response-model"],
)
def test_naming_a_type_from_a_claude_reaching_module_is_not_a_claude_call(addition: str) -> None:
    sources = load_sources()
    sources["app.api.companies"] += "\n\n" + addition
    assert guards(sources) == guards(load_sources())


def test_a_function_of_the_same_name_as_a_class_elsewhere_is_still_flagged() -> None:
    sources = load_sources()
    sources["app.api.companies"] += "\n\nHANDLER = company_research_service.run_claimed_research\n"
    assert guards(sources) != guards(load_sources())


@pytest.mark.parametrize(
    "addition",
    [
        "async def rogue(db, user=Depends(session_service.request_alternative)):\n    pass\n",
        '@router.post("/rogue", dependencies=[Depends(session_service.request_alternative)])\n'
        "async def rogue(db):\n    pass\n",
        "HANDLER = session_service.request_alternative\n",
        "class Rogue:\n    handler = session_service.request_alternative\n",
        "async def outer(db, user):\n"
        "    async def inner(x=session_service.request_alternative):\n        return x\n    return inner\n",
        "async def rogue(db) -> session_service.request_alternative:\n    pass\n",
        "async def rogue(db, user):\n    try:\n        require_ai_features(user)\n"
        "    except (session_service.request_alternative(),):\n        pass\n",
    ],
    ids=[
        "depends-default", "decorator-dependencies", "module-alias", "class-attribute", "nested-default",
        "return-annotation", "except-type-call",
    ],
)
def test_a_claude_load_outside_a_guarded_function_body_is_flagged(addition: str) -> None:
    sources = load_sources()
    sources["app.api.resume_refinement"] += "\n\n" + addition
    assert any(line.startswith("app.api.resume_refinement") and "request_alternative" in line for line in guards(sources))


def test_naming_an_error_class_in_an_except_clause_is_not_a_claude_call() -> None:
    sources = load_sources()
    sources["app.api.resume_refinement"] += (
        "\n\nasync def rogue(db, user):\n    try:\n        require_ai_features(user)\n"
        "    except session_service.SessionNotFound:\n        pass\n"
    )
    assert not any(".rogue()" in line for line in guards(sources))


@pytest.mark.parametrize(
    "body",
    [
        "    background_tasks.add_task(session_service.request_alternative, db, session_id, user.id)",
        "    job = functools.partial(session_service.request_alternative, db)\n    return job",
        "    svc = session_service\n    return await svc.request_alternative(db, session_id, user.id)",
        "    handler = session_service.request_alternative\n    return handler",
    ],
    ids=["add_task", "partial", "alias", "attribute-handed-on"],
)
def test_loading_a_claude_service_without_calling_it_is_a_call_into_claude(body: str) -> None:
    assert _flagged(_with_route("app.api.resume_refinement", body))


def test_access_alone_does_not_clear_a_call_that_needs_a_charge() -> None:
    body = "    require_ai_features(user)\n    return await session_service.start_session(db=db, user_id=user.id)"
    assert _flagged(_with_route("app.api.resume_refinement", body))
    charged = "    await enforce_ai_quota(user, AiCallKind.PREPARE)\n    return await session_service.start_session(db=db)"
    assert not _flagged(_with_route("app.api.resume_refinement", charged))


def test_a_research_run_needs_a_charge_not_just_access() -> None:
    body = "    require_ai_features(user)\n    return await company_research_service.run_claimed_research(claim)"
    assert _flagged(_with_route("app.api.companies", body, params="claim, user"), "app.api.companies")


def test_an_exempt_function_that_gains_a_claude_call_is_flagged() -> None:
    sources = load_sources()
    sources["app.api.resume_refinement"] += (
        "\n\nasync def get_session(db, user, session_id):\n"
        "    await session_service.get_session_state(db, session_id)\n"
        f"    return await {_CLAUDE_CALL}\n"
    )
    assert any(line.startswith("app.api.resume_refinement.get_session()") for line in guards(sources))


def test_an_unguarded_sibling_function_in_a_service_boundary_is_flagged() -> None:
    sources = load_sources()
    sources["app.services.discovery.discovery_score_service"] += (
        "\nasync def score_another(user_id):\n    return await score_discovered_job(user_id)\n"
    )
    assert any(line.startswith("app.services.discovery.discovery_score_service.score_another()") for line in guards(sources))


def test_discovery_scoring_needs_its_per_posting_reservation_not_just_access() -> None:
    sources = load_sources()
    module = "app.services.discovery.discovery_score_service"
    sources[module] += (
        "\nasync def score_one(user_id, job):\n"
        "    allowance = await ai_access_service.background_allowance(user_id, BackgroundAiJob.DISCOVERY_SCORE)\n"
        "    if allowance is None:\n        return\n"
        "    return await score_discovered_job(user_id, job.id, budget=allowance)\n"
    )
    assert any(line.startswith(f"{module}.score_one()") for line in guards(sources))


_PARSE = "    return await extract_resume(text, user_id, job_id, budget=allowance)\n"
_MINT = "    allowance = await ai_access_service.background_allowance(user_id, BackgroundAiJob.RESUME_PARSE)\n"


def _parse_again(body: str) -> dict[str, str]:
    sources = load_sources()
    sources["app.workers.resume_parser_worker"] += f"\nasync def parse_again(text, user_id, job_id):\n{body}"
    return sources


def _parse_again_flagged(body: str) -> bool:
    return any(line.startswith("app.workers.resume_parser_worker.parse_again()") for line in guards(_parse_again(body)))


@pytest.mark.parametrize(
    "body",
    [
        # the answer ignored
        "    await ai_quota_service.reserve_discovery_posting(user_id, user_cap_micro_usd=1)\n" + _PARSE,
        _MINT + _PARSE,
        # checked, but the check does not stop the function
        _MINT + "    if allowance is None:\n        logger.info('no')\n" + _PARSE,
        # a statement between the mint and its check
        _MINT + "    logger.info('minted')\n    if allowance is None:\n        return\n" + _PARSE,
        # the wrong variable, or the wrong test
        _MINT + "    if other is None:\n        return\n" + _PARSE,
        _MINT + "    if allowance is not None:\n        return\n" + _PARSE,
        _MINT + "    if allowance is None:\n        return\n    else:\n        pass\n" + _PARSE,
        # not awaited
        "    allowance = ai_access_service.background_allowance(user_id, BackgroundAiJob.RESUME_PARSE)\n"
        "    if allowance is None:\n        return\n" + _PARSE,
    ],
    ids=["ignored", "unchecked", "check-does-not-stop", "statement-between", "other-variable", "is-not-none",
         "with-else", "not-awaited"],
)
def test_a_minter_whose_answer_is_not_checked_right_away_does_not_count(body: str) -> None:
    assert _parse_again_flagged(body)


def test_a_minter_checked_right_away_clears_it() -> None:
    assert not _parse_again_flagged(_MINT + "    if allowance is None:\n        return\n" + _PARSE)


# --- the shared package's own Claude clients -----------------------------------


@pytest.mark.parametrize(
    "rogue_import",
    [
        "from platform_shared.extraction import ExtractionService",
        "from platform_shared.extraction import ResearchService as R",
        "from platform_shared.extraction import create_with_backoff",
        "from platform_shared.extraction.backoff import stream_with_backoff",
        "from platform_shared.extraction import service",
        "import platform_shared.extraction.research",
        "import platform_shared.extraction as px",
        "from platform_shared import extraction",
        "from platform_shared.extraction import *",
        "from platform_shared.extraction.service import *",
    ],
)
def test_a_module_importing_a_shared_claude_client_is_flagged(rogue_import: str) -> None:
    sources = load_sources()
    sources["app.services.rogue_shared"] = rogue_import + "\n"
    assert any(
        line.startswith("app.services.rogue_shared imports a shared package Claude client") for line in paths(sources)
    )


def test_importing_the_shared_error_types_is_not_a_claude_client() -> None:
    sources = load_sources()
    sources["app.services.rogue_shared"] = (
        "from platform_shared.extraction import ExtractionError, is_transient_failure\n"
    )
    assert not any(line.startswith("app.services.rogue_shared") for line in paths(sources))


# --- the graph reads absolute static imports only ------------------------------


def test_the_app_has_no_relative_imports_or_dynamic_imports() -> None:
    offenders: list[str] = []
    for module, source in load_sources().items():
        for node in ast.walk(ast.parse(source)):
            if isinstance(node, ast.ImportFrom) and node.level > 0:
                offenders.append(f"{module} has a relative import")
            if isinstance(node, ast.Call) and call_name(node) in {"import_module", "__import__"}:
                offenders.append(f"{module} imports dynamically")
    assert offenders == []


def test_the_backend_root_is_this_app() -> None:
    assert (BACKEND / "app").is_dir()
