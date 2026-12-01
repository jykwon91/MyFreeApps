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

# Mounted only when the raid bot is enabled (``discord_enabled``): Discord's signed interactions
# webhook, and the raid planner's save (a signed per-raid link in the Authorization header).
DISCORD_WRITES = frozenset({
    ("POST", "/discord/interactions"),
    ("PUT", "/wow/raids/{web_id}/plan"),
})

SERVE_ONLY_WRITE_ROUTES = PUBLIC_WRITES | OPERATOR_WRITES


@pytest.mark.parametrize(
    ("discord_enabled", "expected"),
    [(False, SERVE_ONLY_WRITE_ROUTES), (True, SERVE_ONLY_WRITE_ROUTES | DISCORD_WRITES)],
    ids=["discord off", "discord on"],
)
def test_serve_only_mounts_exactly_the_known_write_routes(
    monkeypatch: pytest.MonkeyPatch, discord_enabled: bool, expected: frozenset[tuple[str, str]],
) -> None:
    # Production's setting is not assumed: both shapes are checked. ``create_app`` reads the
    # global settings for the Discord routers; monkeypatch restores the value afterwards.
    monkeypatch.setattr(settings, "discord_enabled", discord_enabled)
    serve_app = create_app(settings.model_copy(update={"serve_only": True}))
    mounted = {
        (method.upper(), path)
        for path, operations in serve_app.openapi()["paths"].items()
        for method in operations
        if method not in READ_METHODS
    }
    assert mounted == expected, f"new: {sorted(mounted - expected)}; gone: {sorted(expected - mounted)}"
