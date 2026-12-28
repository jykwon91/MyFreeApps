"""A named-matcher `respond` never refuses a path the API proxy also matches.

Caddy orders `handle` before `respond`, so `respond @docs 404` next to `handle /api/*`
never ran: the docs paths were proxied to the API. The refusal must be its own `handle`
block listed before the proxy's.
"""
from __future__ import annotations

import re
from pathlib import Path

import pytest
import yaml

_REPO_ROOT = Path(__file__).resolve().parents[3]
_CADDYFILES = sorted((_REPO_ROOT / "apps").glob("*/docker/Caddyfile.docker"))
_BARE_MATCHER_RESPOND = re.compile(r"^\s*respond\s+@\S+", re.M)
_DOCS_HANDLE = re.compile(r"^\s*handle @docs \{\n\s*respond 404\n\s*\}", re.M)
_API_HANDLE = re.compile(r"^\s*handle /api/\* \{", re.M)


def _app(path: Path) -> str:
    return path.parent.parent.name


def test_caddyfiles_are_discovered() -> None:
    assert len(_CADDYFILES) >= 6


@pytest.mark.parametrize("path", _CADDYFILES, ids=_app)
def test_no_named_matcher_respond_beside_handles(path: Path) -> None:
    assert not _BARE_MATCHER_RESPOND.search(path.read_text(encoding="utf-8")), (
        f"{path}: `respond @matcher` runs after every `handle` and never fires for paths a handle "
        "matches. Use `handle @matcher { respond ... }` ahead of the handle that matches the path."
    )


@pytest.mark.parametrize("path", _CADDYFILES, ids=_app)
def test_docs_block_matches_app_config_and_precedes_api_proxy(path: Path) -> None:
    config = yaml.safe_load((path.parent.parent / "app.yaml").read_text(encoding="utf-8"))
    text = path.read_text(encoding="utf-8")
    docs = _DOCS_HANDLE.search(text)
    if not config.get("block_api_docs"):
        assert docs is None
        return
    api = _API_HANDLE.search(text)
    assert docs and api, f"{path}: block_api_docs is true but the docs handle or the API handle is missing"
    assert docs.start() < api.start(), f"{path}: the docs handle must come before `handle /api/*`"
