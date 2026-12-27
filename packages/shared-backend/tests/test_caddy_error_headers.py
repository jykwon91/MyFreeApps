"""Caddy's own error responses (a 502 while the API is down, a missing build asset's 404) carry the security headers.

The `header { defer ... }` blocks only wrap a handler that answers. When one fails, Caddy
runs `handle_errors` in its place, so the error response got none of HSTS, nosniff, the CSP
and the rest (and still said `Server: Caddy`). Checked by hand against Caddy 2.11:
without the block a 502 and a 404 came back with no security header at all.
"""
from __future__ import annotations

import re
from pathlib import Path

import pytest
import yaml

from platform_shared.infra.render import _build_permissions_policy

_REPO_ROOT = Path(__file__).resolve().parents[3]
_APPS = sorted(p.parent.parent.name for p in (_REPO_ROOT / "apps").glob("*/docker/Caddyfile.docker"))
_HANDLE_ERRORS = re.compile(r"^    handle_errors \{\n(.*?)^    \}\n", re.S | re.M)


def _config(app: str) -> dict[str, object]:
    return yaml.safe_load((_REPO_ROOT / "apps" / app / "app.yaml").read_text(encoding="utf-8"))


def _error_block(app: str) -> str:
    caddyfile = (_REPO_ROOT / "apps" / app / "docker" / "Caddyfile.docker").read_text(encoding="utf-8")
    blocks = _HANDLE_ERRORS.findall(caddyfile)
    assert len(blocks) == 1, f"apps/{app}/docker/Caddyfile.docker must have exactly one handle_errors block"
    return blocks[0]


def test_apps_are_discovered() -> None:
    assert len(_APPS) >= 6


@pytest.mark.parametrize("app", _APPS)
def test_error_responses_carry_the_security_headers(app: str) -> None:
    config = _config(app)
    block = _error_block(app)
    policy = _build_permissions_policy(config.get("permissions_policy_self") or [])
    expected = [
        'Strict-Transport-Security "max-age=63072000; includeSubDomains; preload"',
        'X-Content-Type-Options "nosniff"',
        'Referrer-Policy "strict-origin-when-cross-origin"',
        f'Permissions-Policy "{policy}"',
        "-Server",
        'X-Frame-Options "DENY"',
        f'Content-Security-Policy "{config["csp"]}"',
    ]
    lines = [line.strip() for line in block.splitlines()]
    missing = [header for header in expected if header not in lines]
    assert not missing, (
        f"apps/{app}: handle_errors lacks {missing}. Edit infra/templates/Caddyfile.docker.j2 and "
        "run `python -m platform_shared.infra.render --all`."
    )


@pytest.mark.parametrize("app", _APPS)
def test_error_headers_are_not_deferred_and_the_body_stays_empty(app: str) -> None:
    """`defer` has no effect on an error route, and a `respond` would change what a 404 sends."""
    lines = [line.strip() for line in _error_block(app).splitlines()]
    assert "defer" not in lines
    assert not any(line.startswith("respond") for line in lines)


@pytest.mark.parametrize("app", _APPS)
def test_a_storage_subdomain_error_keeps_its_own_headers(app: str) -> None:
    """MinIO answers on `storage.{$DOMAIN}`; the app's CSP stays off it, errors included."""
    lines = [line.strip() for line in _error_block(app).splitlines()]
    has_storage = bool(_config(app).get("has_minio_subdomain"))
    assert ("@app_error not host storage.{$DOMAIN}" in lines) is has_storage
