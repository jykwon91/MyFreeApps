"""Helpers and per-app decision tables shared by the conformance test modules (not collected as tests)."""
from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import yaml
from platform_shared.infra import render as _render


# Repo root, relative to this test file: tests/ -> shared-backend/ -> packages/ -> repo/
_REPO_ROOT = Path(__file__).resolve().parents[3]


# Discovered rather than listed, so a new app can't dodge the mobile checks.
_ALL_APPS = _render._list_apps(_REPO_ROOT)

_CADDY_MAX_SIZE = re.compile(r"^\s*max_size\s+(\d+)\s*([A-Za-z]+)\s*$", re.MULTILINE)
# Units as go-humanize (which Caddy uses for ``max_size``) reads them: MB is decimal, MiB binary.
_CADDY_UNIT_BYTES = {"KB": 1000, "MB": 1000**2, "GB": 1000**3, "KiB": 1024, "MiB": 1024**2, "GiB": 1024**3}


def _read(*parts: str) -> str:
    return (_REPO_ROOT.joinpath(*parts)).read_text(encoding="utf-8")


def _app_config(app: str) -> dict[str, Any]:
    return yaml.safe_load(_read("apps", app, "app.yaml"))


def _has_phone_sign_in(app: str) -> bool:
    """A phone app that signs in needs the routes; an app that ships the wiring file must mount it."""
    wiring = _REPO_ROOT / "apps" / app / "backend" / "app" / "api" / "mobile_auth.py"
    return _render.has_phone_sign_in(_app_config(app)) or wiring.exists()


# Every app with a phone app; the ones without sign-in (`mobile_sign_in: false`) still report errors.
_PHONE_APPS = [app for app in _ALL_APPS if _render.is_mobile_app(_app_config(app))]
_PHONE_SIGN_IN_APPS = [app for app in _ALL_APPS if _has_phone_sign_in(app)]


_RELEASE_APPS = [app for app in _PHONE_APPS if _render.has_mobile_release(_app_config(app))]
_WORKFLOW_FILES = sorted((_REPO_ROOT / ".github" / "workflows").glob("*.yml")) + sorted(
    (_REPO_ROOT / "infra" / "templates" / ".github" / "workflows").glob("*.j2")
)


_PHONE_APP_MOBILE_DIRS = [("apps", app, "mobile") for app in _PHONE_APPS] + [("infra", "templates", "scaffold-mobile")]


# Where POST /errors is wired: the canonical app first, then every other app that takes it, and the scaffold.
_SCAFFOLD_BACKEND = ("infra", "templates", "scaffold", "backend")


# The drop box files a phone app's widget target keeps as byte-identical copies of its Share extension's.
_WIDGET_SHARE_COPIES = [
    "InboxContainer.swift",
    "InboxWriter.swift",
    "ShareConstants.swift",
    "ShareError.swift",
    "SharedCapture.swift",
    "SharedInboxOwner.swift",
    "TextSanitizer.swift",
]
