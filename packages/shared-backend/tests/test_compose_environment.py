"""A deployed app runs as production without its env file having to say so.

``environment`` defaults to "development", where the boot guards for Turnstile, email,
SMS, Sentry and Anthropic pass without being configured. An env file that left the
variable out would boot without a captcha and only print its emails.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any, Final

import pytest
import yaml

from platform_shared.infra import render

_REPO_ROOT: Final = Path(__file__).resolve().parents[3]
_APPS: Final = render._list_apps(_REPO_ROOT)
_DEV_OVERLAYS: Final = sorted((_REPO_ROOT / "apps").glob("*/docker-compose.dev.yml"))


def _services(path: Path) -> dict[str, dict[str, Any]]:
    return yaml.safe_load(path.read_text(encoding="utf-8"))["services"]


def _backend_services(app_dir: Path) -> set[str]:
    return {
        name for name, service in _services(app_dir / "docker-compose.yml").items()
        if "-backend:" in service["image"]
    }


@pytest.mark.parametrize("app", _APPS)
def test_every_backend_container_is_production_unless_told_otherwise(app: str) -> None:
    app_dir = _REPO_ROOT / "apps" / app
    services = _services(app_dir / "docker-compose.yml")
    backend = _backend_services(app_dir)

    assert {"api", "migrate"} <= backend
    assert {name: services[name]["environment"].get("ENVIRONMENT") for name in backend} == dict.fromkeys(
        backend, "${ENVIRONMENT:-production}",
    )


@pytest.mark.parametrize("overlay", _DEV_OVERLAYS, ids=lambda path: path.parent.name)
def test_the_dev_overlay_is_development(overlay: Path) -> None:
    services = _services(overlay)
    running = {
        name for name in _backend_services(overlay.parent)
        if "disabled" not in services.get(name, {}).get("profiles", [])
    }

    assert {name: services.get(name, {}).get("environment", {}).get("ENVIRONMENT") for name in running} == (
        dict.fromkeys(running, "${ENVIRONMENT:-development}")
    )
