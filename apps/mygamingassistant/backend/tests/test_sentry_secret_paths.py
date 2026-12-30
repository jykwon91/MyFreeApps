"""Every route with a secret in its path (a token, key or secret) is scrubbed from the events and spans Sentry is sent,
and every signed-out path parameter is named like a secret or listed as public here with the reason."""
from __future__ import annotations

from platform_shared.testing.public_path_parameters import public_path_parameter_problems
from platform_shared.testing.secret_path_routes import secret_path_route_problems

from app.main import app

# Signed-out routes whose path parameters are not secrets, by path template, with why. A
# capability link (one whose value alone grants access) names its parameter token, secret or key.
_PUBLIC_PARAMETERS: dict[str, str] = {
    "/games/{game_slug}/maps": "public catalogue names",
    "/games/{game_slug}/maps/{map_slug}": "public catalogue names",
    "/games/{game_slug}/maps/{map_slug}/zone-density": "public catalogue names",
    "/lineups/{lineup_id}": "ids of entries in the public lineup library",
    "/lineup-packages/{package_id}": "ids of packages in the public lineup library",
    "/lineup-packages/{package_id}/pin": "ids of packages in the public lineup library",
    "/wow/icons/{build}/{file_name}": "static game asset paths",
    "/wow/satellite/{build}/{file_name}": "static game asset paths",
    "/wow/characters/{slug}": "a public Battle.net character name",
    "/wow/characters/{slug}/render.png": "a public Battle.net character name",
    "/wow/characters/{slug}/quests/completed": "a public Battle.net character name",
    "/wow/characters/{slug}/quests/in-progress": "a public Battle.net character name",
    "/wow/guilds/{slug}": "a public guild name",
    "/wow/guilds/{slug}/preview.png": "a public guild name",
    "/wow/guilds/{slug}/help": "a public guild name",
    "/wow/guilds/{slug}/sim": "a public guild name",
    "/wow/guilds/{slug}/recipes": "a public guild name",
    "/wow/guilds/{slug}/reputations": "a public guild name",
    "/wow/guilds/{slug}/refresh": "a public guild name",
    "/wow/feature-requests/{story_id:uuid}": "ids of stories on the public feature board",
    "/wow/feature-requests/{story_id:uuid}/vote": "ids of stories on the public feature board",
}


def test_every_secret_path_route_is_scrubbed_from_sentry() -> None:
    assert secret_path_route_problems(app) == []


def test_every_signed_out_path_parameter_is_secret_or_public() -> None:
    assert public_path_parameter_problems(app, public=_PUBLIC_PARAMETERS) == []
