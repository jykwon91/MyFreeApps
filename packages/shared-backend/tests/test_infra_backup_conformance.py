"""What infra/backup/ assumes about every app and about how it reaches the server."""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from tests.backup_harness import BACKUP_SCRIPTS, REPO_ROOT

APPS = sorted(p.parent.name for p in (REPO_ROOT / "apps").glob("*/docker-compose.yml"))


@pytest.mark.parametrize("app", APPS)
def test_the_apps_database_and_role_are_named_after_it(app: str) -> None:
    compose = (REPO_ROOT / "apps" / app / "docker-compose.yml").read_text(encoding="utf-8")

    assert re.search(rf"POSTGRES_USER: {app}\n", compose)
    assert re.search(rf"POSTGRES_DB: {app}\n", compose)


@pytest.mark.parametrize("app", APPS)
def test_the_app_names_the_bucket_holding_its_files(app: str) -> None:
    example = (REPO_ROOT / "apps" / app / "backend" / ".env.docker.example").read_text(encoding="utf-8")

    assert re.search(r"^MINIO_BUCKET=\S+", example, re.MULTILINE)


def test_a_change_to_the_scripts_reaches_the_server() -> None:
    """deploy-landing.yml is what moves the server's checkout, after Landing CI."""
    ci = (REPO_ROOT / ".github" / "workflows" / "ci-landing.yml").read_text(encoding="utf-8")

    assert "- 'infra/backup/**'" in ci


def test_the_scripts_are_checked_out_with_unix_line_endings() -> None:
    attributes = (REPO_ROOT / ".gitattributes").read_text(encoding="utf-8")

    assert "infra/backup/** text eol=lf" in attributes
    for script in Path(BACKUP_SCRIPTS).iterdir():
        assert b"\r\n" not in script.read_bytes(), script.name
