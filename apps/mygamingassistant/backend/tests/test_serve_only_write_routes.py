"""The writes the production (serve_only) app accepts, frozen.

Production is a public library, so a new write route there is a decision, not a side effect:
adding one means adding it to ``SERVE_ONLY_WRITE_ROUTES`` below, with its defenses listed in
apps/mygamingassistant/CLAUDE.md -> serve_only contract. Content and auth writes (lineups, packages
editing, sources, scheduler, admin, register, reset, account) must never appear here.
"""
import pytest

from app.core.config import settings
from app.main import create_app

READ_METHODS = frozenset({"get", "head", "options"})

# Anonymous public input sinks, each with its own limits (Turnstile, per-IP, daily caps or body cap).
PUBLIC_WRITES = frozenset({
    ("POST", "/errors"),  # phone/browser error reports: per-network + app-wide caps, body cap, no Turnstile
    ("POST", "/wow/chat/turn"),
    ("POST", "/wow/feature-requests"),
    ("POST", "/wow/feature-requests/{story_id}/vote"),
    ("DELETE", "/wow/feature-requests/{story_id}/vote"),
    ("POST", "/wow/guilds/{slug}/refresh"),
    ("POST", "/wow/items/extract"),
    ("POST", "/wow/prices/refresh"),
    ("POST", "/lineup-packages/{package_id}/pin"),
    ("POST", "/donations/kofi-webhook"),  # signed webhook, inert on MGA
})

# The operator's sign-in and triage (superuser only).
OPERATOR_WRITES = frozenset({
    ("POST", "/auth/jwt/login"),
    ("POST", "/auth/jwt/logout"),
    ("POST", "/auth/totp/disable"),
    ("POST", "/auth/totp/login"),
    ("POST", "/auth/totp/setup"),
    ("POST", "/auth/totp/verify"),
    ("PATCH", "/wow/feature-requests/triage/stories/{story_id}"),
    ("POST", "/wow/feature-requests/triage/stories/{story_id}/merge"),
    ("POST", "/wow/feature-requests/triage/submissions/mark-triaged"),
})

SERVE_ONLY_WRITE_ROUTES = PUBLIC_WRITES | OPERATOR_WRITES


def test_serve_only_mounts_exactly_the_known_write_routes(monkeypatch: pytest.MonkeyPatch) -> None:
    # Discord's interactions webhook mounts only when enabled; production's list is the disabled shape.
    monkeypatch.setattr(settings, "discord_enabled", False)
    serve_app = create_app(settings.model_copy(update={"serve_only": True}))
    mounted = {
        (method.upper(), path)
        for path, operations in serve_app.openapi()["paths"].items()
        for method in operations
        if method not in READ_METHODS
    }
    assert mounted == SERVE_ONLY_WRITE_ROUTES, (
        f"new: {sorted(mounted - SERVE_ONLY_WRITE_ROUTES)}; gone: {sorted(SERVE_ONLY_WRITE_ROUTES - mounted)}"
    )
