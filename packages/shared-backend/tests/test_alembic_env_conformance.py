"""Every app's (and the scaffold's) ``alembic/env.py`` takes the migration lock through the shared helper.

A hand-written ``pg_advisory_unlock`` in a ``finally`` runs inside a failed migration's aborted
transaction and hides the migration's real error; ``run_migrations_locked`` rolls back first.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from platform_shared.infra import render as _render

_REPO_ROOT = Path(__file__).resolve().parents[3]
_SCAFFOLD = "infra/templates/scaffold"
_APP_DIRS = [f"apps/{app}" for app in _render._list_apps(_REPO_ROOT)] + [_SCAFFOLD]
_WITH_ALEMBIC = [d for d in _APP_DIRS if (_REPO_ROOT / d / "backend/alembic/env.py").exists()]


def test_scaffold_and_most_apps_are_walked() -> None:
    assert _SCAFFOLD in _WITH_ALEMBIC
    assert len(_WITH_ALEMBIC) >= 7


@pytest.mark.parametrize("app_dir", _WITH_ALEMBIC)
def test_env_locks_through_the_shared_helper(app_dir: str) -> None:
    env = (_REPO_ROOT / app_dir / "backend/alembic/env.py").read_text(encoding="utf-8")
    assert "run_migrations_locked(connection, MIGRATION_LOCK_ID," in env
    assert "pg_advisory" not in env
