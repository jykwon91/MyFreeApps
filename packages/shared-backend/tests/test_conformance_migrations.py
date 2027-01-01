"""Conformance: every migration a server runs goes through the compose ``migrate`` service.

``migrate`` is the one service meant to hold the database owner's credentials. Deploys rely on
compose running it before the api and workers, so nothing may migrate from one of those instead.
(infra/backup/restore.sh is run for real in test_infra_backup.py.)
"""

from __future__ import annotations

import re
from typing import Any

import pytest
import yaml

from tests.conformance_support import _REPO_ROOT, _read


_APPS = sorted(path.parent.name for path in (_REPO_ROOT / "apps").glob("*/docker-compose.yml"))

_DEPLOY_TEMPLATE = ("infra", "templates", ".github", "workflows", "deploy.yml.j2")


def _services(app: str) -> dict[str, Any]:
    return yaml.safe_load(_read("apps", app, "docker-compose.yml"))["services"]


@pytest.mark.parametrize("app", _APPS)
def test_migrate_finishes_before_anything_else_runs_the_backend(app: str) -> None:
    services = _services(app)
    assert "migrate" in services, f"{app} has no migrate service, so nothing migrates it on deploy or restore"
    migrate = services["migrate"]
    assert migrate["command"] == ["alembic", "upgrade", "head"]

    others = [name for name, service in services.items() if name != "migrate" and service["image"] == migrate["image"]]

    assert "api" in others
    for name in others:
        assert services[name]["depends_on"]["migrate"] == {"condition": "service_completed_successfully"}, name


@pytest.mark.parametrize(
    "workflow", [_DEPLOY_TEMPLATE, *((".github", "workflows", f"deploy-{app}.yml") for app in _APPS)],
    ids=lambda parts: parts[-1],
)
def test_a_deploy_leaves_migrating_to_compose_up(workflow: tuple[str, ...]) -> None:
    text = _read(*workflow)

    assert "alembic" not in text
    # `up` with its dependencies, and `set -e` so a failed migration fails the deploy.
    assert re.search(r"^\s*app_compose up -d --remove-orphans$", text, re.MULTILINE)
    assert re.search(r"^\s*set -e$", text, re.MULTILINE)


def test_mybookkeepers_api_and_workers_never_migrate() -> None:
    """They are the first to run as a database role that can't change the schema."""
    dockerfile = _read("apps", "mybookkeeper", "docker", "backend.Dockerfile")
    assert not re.search(r"^ENTRYPOINT\b", dockerfile, re.MULTILINE)

    for name, service in _services("mybookkeeper").items():
        if name != "migrate":
            assert "alembic" not in f"{service.get('entrypoint')} {service.get('command')}", name
