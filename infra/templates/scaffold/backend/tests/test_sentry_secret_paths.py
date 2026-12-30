"""Every route with a secret in its path (a token, key or secret) is scrubbed from the events and spans Sentry is sent."""
from __future__ import annotations

from platform_shared.testing.secret_path_routes import secret_path_route_problems

from app.main import app


def test_every_secret_path_route_is_scrubbed_from_sentry() -> None:
    assert secret_path_route_problems(app) == []
