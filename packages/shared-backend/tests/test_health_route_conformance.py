"""Every app's ``api/health.py`` is the scaffold's: thin route, repository ping, shared version module.

The route reads ``GIT_COMMIT`` from ``app.core.version`` (not a lazy ``from app.main import``,
which hid a circular import) and reaches the database only through
``app.repositories.system.health_repo.ping_database`` (not a ``db.execute`` in the route).
MyBookkeeper serves ``/health`` from ``main.py`` and has no ``api/health.py``, so it isn't walked.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from platform_shared.infra import render as _render

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCAFFOLD = "infra/templates/scaffold"
_APP_DIRS = [f"apps/{app}" for app in _render._list_apps(_REPO_ROOT)] + [_SCAFFOLD]
_WITH_HEALTH_ROUTE = [d for d in _APP_DIRS if (_REPO_ROOT / d / "backend/app/api/health.py").exists()]
_FORBIDDEN_IN_ROUTE = ("from app.main import", "from sqlalchemy", "AsyncSessionLocal", ".execute(")


def test_scaffold_and_most_apps_are_walked() -> None:
    assert _SCAFFOLD in _WITH_HEALTH_ROUTE
    assert len(_WITH_HEALTH_ROUTE) >= 6


@pytest.mark.parametrize("app_dir", _WITH_HEALTH_ROUTE)
def test_health_route_is_thin(app_dir: str) -> None:
    route = (_REPO_ROOT / app_dir / "backend/app/api/health.py").read_text(encoding="utf-8")
    for forbidden in _FORBIDDEN_IN_ROUTE:
        assert forbidden not in route, f"{app_dir}: api/health.py contains {forbidden!r}; use app.core.version and the repository"
    assert "from app.core.version import GIT_COMMIT" in route


@pytest.mark.parametrize("app_dir", _WITH_HEALTH_ROUTE)
def test_version_module_exists(app_dir: str) -> None:
    version = (_REPO_ROOT / app_dir / "backend/app/core/version.py").read_text(encoding="utf-8")
    assert "GIT_COMMIT = resolve_git_commit()" in version
