"""The shared Caddyfile template names no app's pages, so every rendered Caddyfile reads the same way."""
from __future__ import annotations

from pathlib import Path

_TEMPLATE = Path(__file__).resolve().parents[3] / "infra" / "templates" / "Caddyfile.docker.j2"
_APP_SPECIFIC = ("wow", "mygamingassistant", "mybookkeeper", "myjobhunter", "myrecipes")


def test_template_has_no_app_specific_names() -> None:
    text = _TEMPLATE.read_text(encoding="utf-8").lower()
    found = [name for name in _APP_SPECIFIC if name in text]
    assert not found, f"infra/templates/Caddyfile.docker.j2 mentions {found}; use neutral example names"
