"""No test may skip itself for a reason that hides missing coverage.

The lineup, package and source tests need Postgres and a logged-in user. A
fixture that ``pytest.skip``ped when the login failed turned a broken database
or a broken login route into a green run with those tests quietly missing. They
assert now, so the run fails loudly. This guard keeps new skips out: only the
files below may skip, each for a reason that is about the machine, not the code.
"""
from __future__ import annotations

import ast
from pathlib import Path

TESTS = Path(__file__).resolve().parent

# file -> why skipping there is safe (a tool or data this machine may lack, never the app or its database)
ALLOWED_SKIPPERS = {
    "test_poster_extractor.py": "ffmpeg is not on PATH",
    "test_wow_quests_generator.py": "the quest index has not been built (placeholder data)",
    "test_wow_refresh_run_sh.py": "run.sh and install.sh are for macOS",
}
_SKIP_NAMES = {"skip", "skipif"}


def _skips(path: Path) -> list[int]:
    """Lines that skip: ``pytest.skip(...)``, ``@pytest.mark.skip`` / ``skipif``."""
    return [
        node.lineno
        for node in ast.walk(ast.parse(path.read_text(encoding="utf-8")))
        if isinstance(node, ast.Attribute)
        and node.attr in _SKIP_NAMES
        and (
            (isinstance(node.value, ast.Name) and node.value.id == "pytest")
            or (isinstance(node.value, ast.Attribute) and node.value.attr == "mark")
        )
    ]


def test_only_allowed_test_files_skip() -> None:
    offenders = {
        path.name: _skips(path)
        for path in sorted(TESTS.rglob("test_*.py"))
        if path.name != Path(__file__).name and path.name not in ALLOWED_SKIPPERS and _skips(path)
    }
    assert offenders == {}, f"these tests skip themselves; assert instead, or allow the file with a reason: {offenders}"


def test_every_allowed_skipper_still_skips() -> None:
    stale = [name for name in ALLOWED_SKIPPERS if not _skips(TESTS / name)]
    assert stale == [], f"no longer skip, remove from ALLOWED_SKIPPERS: {stale}"
