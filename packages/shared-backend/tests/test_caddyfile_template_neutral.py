"""The shared Caddyfile template names no app's pages, so every rendered Caddyfile reads the same way."""
from __future__ import annotations

from pathlib import Path

_REPO_ROOT = Path(__file__).resolve().parents[3]
_TEMPLATE = _REPO_ROOT / "infra" / "templates" / "Caddyfile.docker.j2"
_APP_SPECIFIC = (*sorted(p.name for p in (_REPO_ROOT / "apps").iterdir() if p.is_dir()), "wow")


def test_apps_are_discovered() -> None:
    assert len(_APP_SPECIFIC) > 6


def test_template_has_no_app_specific_names() -> None:
    text = _TEMPLATE.read_text(encoding="utf-8").lower()
    found = [name for name in _APP_SPECIFIC if name in text]
    assert not found, f"infra/templates/Caddyfile.docker.j2 mentions {found}; use neutral example names"
