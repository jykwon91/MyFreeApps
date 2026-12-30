"""``secret_path_route_problems``: the walk finds the secret routes, and fails when the scrub doesn't cover one."""
from __future__ import annotations

from unittest.mock import patch

from fastapi import APIRouter, FastAPI

from platform_shared.testing.secret_path_routes import secret_path_route_problems


def _app() -> FastAPI:
    app = FastAPI()
    invites = APIRouter(prefix="/invites")

    @app.get("/calendar/{token}.ics")
    def _calendar(token: str) -> None: ...

    @invites.get("/{token}/info")
    def _info(token: str) -> None: ...

    @app.get("/orders/{order_id}")
    def _order(order_id: str) -> None: ...

    app.include_router(invites)
    return app


def test_an_app_whose_secret_routes_the_scrub_covers_has_no_problems() -> None:
    assert secret_path_route_problems(_app()) == []


def test_hooks_that_are_not_registered_fail_the_walk() -> None:
    with patch("platform_shared.testing.secret_path_routes._registered_hooks", return_value={}):
        problems = secret_path_route_problems(_app())
    assert problems == [
        "init_sentry registers no before_send, so no secret path value is scrubbed",
        "init_sentry registers no before_send_span, so no secret path value is scrubbed",
    ]


def test_hooks_that_leave_the_value_in_fail_each_secret_route_and_only_those() -> None:
    hooks = {"before_send": lambda event, _hint: event, "before_send_span": lambda span, _hint: span}
    with patch("platform_shared.testing.secret_path_routes._registered_hooks", return_value=hooks):
        problems = secret_path_route_problems(_app())
    assert problems == [
        "/calendar/{token}.ics: a secret path value is still in the event Sentry is sent",
        "/calendar/{token}.ics: a secret path value is still in the request span Sentry is sent",
        "/invites/{token}/info: a secret path value is still in the event Sentry is sent",
        "/invites/{token}/info: a secret path value is still in the request span Sentry is sent",
    ]
