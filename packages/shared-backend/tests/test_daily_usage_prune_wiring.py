"""Every app that keeps ``daily_usage_counters`` prunes it at startup; nothing else would."""
from __future__ import annotations

from pathlib import Path

import pytest

_REPO_ROOT = Path(__file__).resolve().parents[3]
_QUOTA_MODULES = ("daily_quota_repo", "daily_usage_counter")
_APPS = sorted(
    backend.parent.name
    for backend in (_REPO_ROOT / "apps").glob("*/backend")
    if any(
        module in path.read_text(encoding="utf-8")
        for path in (backend / "app").rglob("*.py")
        for module in _QUOTA_MODULES
    )
)


def test_the_apps_with_a_daily_quota_are_found() -> None:
    """Guards the discovery above: an empty list would check nothing."""
    assert {"myjobhunter", "mylanguagetutor", "mygamingassistant"} <= set(_APPS)


@pytest.mark.parametrize("app", _APPS)
def test_startup_prunes_expired_daily_usage(app: str) -> None:
    main = (_REPO_ROOT / "apps" / app / "backend" / "app" / "main.py").read_text(encoding="utf-8")
    assert "prune_daily_usage=build_daily_usage_prune_hook(unit_of_work_factory=unit_of_work)," in main, (
        f"apps/{app} consumes daily_usage_counters but its lifespan never prunes them: pass "
        "prune_daily_usage=build_daily_usage_prune_hook(unit_of_work_factory=unit_of_work) to create_app_lifespan."
    )
