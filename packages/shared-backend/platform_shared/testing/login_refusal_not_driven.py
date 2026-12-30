"""The sign-in routes an app serves, for the probe's ``refusal_not_driven``: their 429 is audited to the database first."""
from __future__ import annotations

from fastapi import FastAPI

from platform_shared.testing.anonymous_routes import AnonymousRouteWalk

LOGIN_ROUTES = ("POST /auth/jwt/login", "POST /auth/mobile/login", "POST /auth/totp/login")
LOGIN_REFUSAL_NOT_DRIVEN_REASON = (
    "make_check_login_ip_limit writes the refusal to auth_events before it raises 429, and the probe has no database "
    "of its own: driving it writes a row to the database the app is configured with (a developer's, run locally), "
    "and without migrated tables (MyBookkeeper's tests run on in-memory SQLite) the route answers 500; the "
    "dependency's 429 and its audit row are tested against a database in the shared package's test_rate_limit.py"
)


def login_routes_not_driven(app: FastAPI) -> dict[str, str]:
    """Each of the three sign-in routes ``app`` serves (an app without a phone sign-in has no ``/auth/mobile/login``)."""
    served = {verdict.name for verdict in AnonymousRouteWalk(app).verdicts()}
    return {name: LOGIN_REFUSAL_NOT_DRIVEN_REASON for name in LOGIN_ROUTES if name in served}
