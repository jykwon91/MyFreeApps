"""The writes the production (serve_only) app accepts, frozen.

Production is a public library, so a new write route there is a decision, not a side effect:
adding one means adding it to ``SERVE_ONLY_WRITE_ROUTES`` below, with its defenses listed in
apps/mygamingassistant/CLAUDE.md -> serve_only contract. Content and auth writes (lineups, packages
editing, sources, scheduler, admin, register, reset, account) must never appear here.
"""
import pytest
from fastapi.routing import APIRoute, iter_route_contexts
from starlette.routing import Host, Mount

from app.core.config import settings
from app.main import create_app

READ_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})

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

# The sim runner's post of computed results: bearer SIM_EXPORT_TOKEN, 404 while unset.
MACHINE_WRITES = frozenset({
    ("POST", "/wow/sim-export/results"),
})

# Mounted only when the raid bot is enabled (``discord_enabled``): Discord's signed interactions
# webhook, and the raid planner's save (a signed per-raid link in the Authorization header).
DISCORD_WRITES = frozenset({
    ("POST", "/discord/interactions"),
    ("PUT", "/wow/raids/{web_id}/plan"),
})

SERVE_ONLY_WRITE_ROUTES = PUBLIC_WRITES | OPERATOR_WRITES | MACHINE_WRITES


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
    # Walk the real route table (nested routers flattened), not the OpenAPI schema, so routes with
    # ``include_in_schema=False`` are covered too. HEAD/OPTIONS are not writes.
    mounted: set[tuple[str, str]] = set()
    for context in iter_route_contexts(serve_app.routes):
        route = context.original_route
        if isinstance(route, APIRoute):
            mounted.update((method, context.path_format) for method in context.methods if method not in READ_METHODS)
            continue
        # Docs/openapi are plain read-only ``Route``s; a sub-app or websocket can hide writes.
        assert not isinstance(route, (Mount, Host)), f"sub-app mounted at {context.path}"
        writes = {method for method in (context.methods or set()) if method not in READ_METHODS}
        assert not writes, f"non-APIRoute {context.path} accepts {sorted(writes)}"
    assert mounted == expected, f"new: {sorted(mounted - expected)}; gone: {sorted(expected - mounted)}"
