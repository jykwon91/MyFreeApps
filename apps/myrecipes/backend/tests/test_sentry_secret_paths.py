"""Every route with a secret in its path (a token, key or secret) is scrubbed from the events and spans Sentry is sent,
and every signed-out path parameter is named like a secret or listed as public here with the reason."""
from __future__ import annotations

from platform_shared.testing.public_path_parameters import public_path_parameter_problems
from platform_shared.testing.secret_path_routes import secret_path_route_problems

from app.main import app

# Signed-out routes whose path parameters are not secrets, by path template, with why. A
# capability link (one whose value alone grants access) names its parameter token, secret or key.
_PUBLIC_PARAMETERS: dict[str, str] = {
    "/recipes/{recipe_id}": "recipes are public by design (the viewer's own or a public recipe); visibility is checked in the service, not hidden behind the id",
    "/recipes/{recipe_id}/versions": "the version list of a recipe the viewer may read",
    "/recipes/{recipe_id}/versions/{version_id}": "a version of a recipe the viewer may read",
    "/recipes/{recipe_id}/versions/{version_id}/diff": "a diff of versions of a recipe the viewer may read",
}


def test_every_secret_path_route_is_scrubbed_from_sentry() -> None:
    assert secret_path_route_problems(app) == []


def test_every_signed_out_path_parameter_is_secret_or_public() -> None:
    assert public_path_parameter_problems(app, public=_PUBLIC_PARAMETERS) == []
