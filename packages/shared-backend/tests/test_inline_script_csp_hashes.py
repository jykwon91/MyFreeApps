"""Every inline <script> in an app's index.html is allowed by its CSP hash.

The CSP ``script-src`` has no ``'unsafe-inline'``, so the browser runs an
inline script only if its exact sha256 is listed. Any byte change to the
script (a comment, whitespace) changes the hash, and the build still succeeds
while the browser silently blocks the script — for the theme bootstrap that
means dark-mode users see a light-theme flash. Hash the LF bytes, as CI and
the image build check out (``.gitattributes``) and Vite ships them verbatim.
See rules/inline-script-csp-hashes.md.
"""
from __future__ import annotations

import base64
import hashlib
import re
from pathlib import Path

import pytest
import yaml

from platform_shared.infra.theme_bootstrap import (
    THEME_BOOTSTRAP_SOURCE,
    splice_theme_bootstrap,
    theme_bootstrap_body,
    theme_bootstrap_csp_source,
)

_REPO_ROOT = Path(__file__).resolve().parents[3]
_APPS = sorted(
    p.parent.name
    for p in (_REPO_ROOT / "apps").glob("*/app.yaml")
    if (p.parent / "frontend" / "index.html").is_file()
)
_SCAFFOLD_INDEX = _REPO_ROOT / "infra" / "templates" / "scaffold" / "frontend" / "index.html"
_INLINE_SCRIPT = re.compile(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", re.S)
_SHA256_SOURCE = re.compile(r"'sha256-[A-Za-z0-9+/=]+'")


def _inline_script_hashes(app: str) -> set[str]:
    html = (_REPO_ROOT / "apps" / app / "frontend" / "index.html").read_text(encoding="utf-8")
    bodies = _INLINE_SCRIPT.findall(html.replace("\r\n", "\n"))
    return {
        "'sha256-" + base64.b64encode(hashlib.sha256(body.encode("utf-8")).digest()).decode() + "'"
        for body in bodies
    }


def _script_src_hashes(app: str) -> set[str]:
    config = yaml.safe_load((_REPO_ROOT / "apps" / app / "app.yaml").read_text(encoding="utf-8"))
    [script_src] = [
        directive for directive in config["csp"].split(";")
        if directive.split()[:1] == ["script-src"]
    ]
    return set(_SHA256_SOURCE.findall(script_src))


def test_apps_are_discovered() -> None:
    assert "mybookkeeper" in _APPS and len(_APPS) >= 2


@pytest.mark.parametrize("app", _APPS)
def test_every_inline_script_hash_is_in_script_src(app: str) -> None:
    missing = _inline_script_hashes(app) - _script_src_hashes(app)
    assert not missing, (
        f"apps/{app}/frontend/index.html has inline script(s) hashing to {sorted(missing)}, "
        f"absent from apps/{app}/app.yaml csp script-src — the browser blocks them. "
        "Add the hash and re-render (rules/inline-script-csp-hashes.md)."
    )


@pytest.mark.parametrize("app", _APPS)
def test_script_src_lists_no_stale_hashes(app: str) -> None:
    stale = _script_src_hashes(app) - _inline_script_hashes(app)
    assert not stale, (
        f"apps/{app}/app.yaml csp script-src lists {sorted(stale)}, which matches no inline "
        f"script in apps/{app}/frontend/index.html — remove it."
    )


@pytest.mark.parametrize("app", _APPS)
def test_inline_script_is_the_single_source(app: str) -> None:
    """Each app's script is the one in infra/templates/theme-bootstrap.js, byte for byte."""
    html = (_REPO_ROOT / "apps" / app / "frontend" / "index.html").read_text(encoding="utf-8")
    assert _INLINE_SCRIPT.findall(html.replace("\r\n", "\n")) == [theme_bootstrap_body(_REPO_ROOT)], (
        f"apps/{app}/frontend/index.html has a hand-edited theme-bootstrap script; edit "
        f"{THEME_BOOTSTRAP_SOURCE} and run `python -m platform_shared.infra.render --all`."
    )


def test_scaffold_inline_script_is_the_single_source() -> None:
    html = _SCAFFOLD_INDEX.read_text(encoding="utf-8").replace("\r\n", "\n")
    assert _INLINE_SCRIPT.findall(html) == [theme_bootstrap_body(_REPO_ROOT)], (
        f"{_SCAFFOLD_INDEX} is out of step with {THEME_BOOTSTRAP_SOURCE}; "
        "run `python -m platform_shared.infra.render --all`."
    )


@pytest.mark.parametrize("app", _APPS)
def test_csp_pins_the_single_source_hash(app: str) -> None:
    """The hash pinned in app.yaml is the sha256 of the source, hashed independently here."""
    body = theme_bootstrap_body(_REPO_ROOT)
    expected = "'sha256-" + base64.b64encode(hashlib.sha256(body.encode("utf-8")).digest()).decode() + "'"
    assert theme_bootstrap_csp_source(_REPO_ROOT) == expected
    assert _script_src_hashes(app) == {expected}, (
        f"apps/{app}/app.yaml csp must pin {expected}, the hash of {THEME_BOOTSTRAP_SOURCE}."
    )


def test_source_survives_blocked_storage() -> None:
    """Reading localStorage throws where storage is blocked; the script must not."""
    source = (_REPO_ROOT / THEME_BOOTSTRAP_SOURCE).read_text(encoding="utf-8")
    assert re.search(r"try\{[^}]*localStorage\.getItem\([^)]*\)[^}]*\}catch", source)


def test_splice_replaces_the_body_and_rejects_untagged_pages() -> None:
    page = "<head><script data-theme-bootstrap>old</script></head>"
    assert splice_theme_bootstrap(page, _REPO_ROOT) == (
        "<head><script data-theme-bootstrap>" + theme_bootstrap_body(_REPO_ROOT) + "</script></head>"
    )
    with pytest.raises(ValueError, match="exactly one"):
        splice_theme_bootstrap("<head><script>old</script></head>", _REPO_ROOT)
