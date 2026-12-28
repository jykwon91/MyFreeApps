"""Every rendered app Caddyfile passes `caddy validate`, and every app's caddy service is health-checked.

A Caddyfile that fails to load makes the container exit on start; nothing else in CI parses
one. The binary is the checksum-pinned release ci-shared-backend.yml installs (CADDY_BIN).
Without it the validation tests skip locally and fail under CI, so the gate can't go quiet.
"""
from __future__ import annotations

import os
import subprocess
from pathlib import Path

import pytest
import yaml

_REPO_ROOT = Path(__file__).resolve().parents[3]
_APP_DIRS = sorted(p.parent.parent for p in (_REPO_ROOT / "apps").glob("*/docker/Caddyfile.docker"))
_CADDY_BIN = os.environ.get("CADDY_BIN")


def _name(app_dir: Path) -> str:
    return app_dir.name


def test_apps_are_discovered() -> None:
    assert len(_APP_DIRS) >= 6


def test_ci_has_a_caddy_binary() -> None:
    if os.environ.get("CI") and not _CADDY_BIN:
        pytest.fail("CADDY_BIN is unset in CI: ci-shared-backend.yml must install Caddy and export it")


@pytest.mark.skipif(not _CADDY_BIN, reason="CADDY_BIN not set; CI installs Caddy and sets it")
@pytest.mark.parametrize("app_dir", _APP_DIRS, ids=_name)
def test_rendered_caddyfile_validates(app_dir: Path) -> None:
    assert _CADDY_BIN
    caddyfile = app_dir / "docker" / "Caddyfile.docker"
    result = subprocess.run(
        [_CADDY_BIN, "validate", "--adapter", "caddyfile", "--config", str(caddyfile)],
        capture_output=True,
        text=True,
        env={**os.environ, "DOMAIN": "example.test"},
        timeout=60,
        check=False,
    )
    assert result.returncode == 0, f"{caddyfile} failed caddy validate:\n{result.stderr}"


@pytest.mark.parametrize("app_dir", _APP_DIRS, ids=_name)
def test_caddy_service_is_health_checked(app_dir: Path) -> None:
    compose = yaml.safe_load((app_dir / "docker-compose.yml").read_text(encoding="utf-8"))
    assert "healthcheck" in compose["services"]["caddy"], (
        f"apps/{app_dir.name}: the caddy service needs a healthcheck so the deploy can wait on it"
    )


@pytest.mark.parametrize("app_dir", _APP_DIRS, ids=_name)
def test_deploy_waits_for_caddy_health(app_dir: Path) -> None:
    workflow = (_REPO_ROOT / ".github" / "workflows" / f"deploy-{app_dir.name}.yml").read_text(encoding="utf-8")
    assert "Wait for caddy health check" in workflow, (
        f"deploy-{app_dir.name}.yml must fail when the caddy container is not healthy"
    )
    # The run log is public: print the probe's health log, never caddy's access log (URIs, client IPs).
    assert "json .State.Health.Log" in workflow
    assert "logs caddy" not in workflow
