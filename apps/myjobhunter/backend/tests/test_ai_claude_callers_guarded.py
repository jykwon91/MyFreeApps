"""Every module that reaches Claude is behind an AI guard (a route's quota gate or the background access check).

A new caller fails the first test until it is listed here with the file that guards it, and the
second test checks that file still carries the guard.
"""
from __future__ import annotations

import re
from pathlib import Path

import pytest

_APP = Path(__file__).resolve().parents[1] / "app"

# Modules that import the Claude service or the Anthropic SDK.
_CLAUDE_IMPORT = re.compile(r"^\s*(from\s+\S*claude_service\s+import|from\s+app\.services\.extraction\s+import\s+claude_service|import\s+anthropic|from\s+anthropic)", re.M)
_SERVICE_ITSELF = {"services/extraction/claude_service.py"}

# caller module -> (file holding its guard, text that guard must contain)
_REQUEST_GATE = "enforce_ai_quota"
_ACCESS_CHECK = "ai_enabled_for_user_id"
GUARDS: dict[str, tuple[str, str]] = {
    "services/application/jd_parsing_service.py": ("api/applications.py", _REQUEST_GATE),
    "services/extraction/jd_url_parser.py": ("api/applications.py", "gate_url_fallback"),
    "services/job_analysis/job_analysis_service.py": ("api/job_analysis.py", _REQUEST_GATE),
    "services/company/company_research_service.py": ("api/companies.py", "require_ai_features"),
    "services/people/outreach_draft_service.py": ("api/people.py", _REQUEST_GATE),
    "services/resume_refinement/rewrite_service.py": ("api/resume_refinement.py", "require_ai_features"),
    "services/resume_refinement/critique_service.py": ("services/resume_refinement/session_lifecycle_service.py", _ACCESS_CHECK),
    "workers/resume_parser_worker.py": ("workers/resume_parser_worker.py", _ACCESS_CHECK),
}
# Background scoring reaches Claude through job_analysis_service.score_discovered_job.
EXTRA_GUARDS: list[tuple[str, str]] = [
    ("services/discovery/discovery_score_service.py", _ACCESS_CHECK),
    ("api/resume_refinement.py", _REQUEST_GATE),
    ("api/applications.py", _REQUEST_GATE),
]


def _claude_callers() -> set[str]:
    found: set[str] = set()
    for path in _APP.rglob("*.py"):
        relative = path.relative_to(_APP).as_posix()
        if relative in _SERVICE_ITSELF:
            continue
        if _CLAUDE_IMPORT.search(path.read_text()):
            found.add(relative)
    return found


def test_every_module_that_reaches_claude_is_listed_with_its_guard() -> None:
    assert _claude_callers() == set(GUARDS), (
        "A module now imports the Claude service (or the Anthropic SDK), or one stopped. "
        "Gate it with enforce_ai_quota / require_ai_features / ai_enabled_for_user_id and list it in GUARDS."
    )


@pytest.mark.parametrize(("caller", "guard"), sorted(GUARDS.items()))
def test_each_guard_is_still_in_its_file(caller: str, guard: tuple[str, str]) -> None:
    guard_file, marker = guard
    assert marker in (_APP / guard_file).read_text(), f"{guard_file} no longer carries {marker} for {caller}"


@pytest.mark.parametrize(("guard_file", "marker"), EXTRA_GUARDS)
def test_the_other_entry_points_carry_their_guards(guard_file: str, marker: str) -> None:
    assert marker in (_APP / guard_file).read_text()
