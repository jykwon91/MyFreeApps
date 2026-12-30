"""``secret_path_route_problems``: the walk finds the secret routes, sends each a real request,
and fails when what Sentry is sent still holds the value."""
from __future__ import annotations

from unittest.mock import patch

from fastapi import APIRouter, FastAPI

from platform_shared.testing.secret_path_routes import secret_path_route_problems

_EVERY_SECRET_ROUTE = [
    "GET /calendar/{token}.ics: a secret path value is in what Sentry is sent",
    "GET /files/{secret_path:path}: a secret path value is in what Sentry is sent",
    "GET /invites/{token}/info: a secret path value is in what Sentry is sent",
    "GET /meters/{api_key:float}: a secret path value is in what Sentry is sent",
    "GET /reports/{report_hash:int}: a secret path value is in what Sentry is sent",
]


def _app(root_path: str = "") -> FastAPI:
    app = FastAPI(root_path=root_path)
    invites = APIRouter(prefix="/invites")

    @app.get("/calendar/{token}.ics")
    def _calendar(token: str) -> None:
        raise RuntimeError(f"feed {token}")

    @invites.get("/{token}/info")
    def _info(token: str) -> None: ...

    @app.get("/files/{secret_path:path}")
    def _files(secret_path: str) -> None: ...

    @app.get("/meters/{api_key:float}")
    def _meter(api_key: float) -> None: ...

    @app.get("/reports/{report_hash:int}")
    def _report(report_hash: int) -> None: ...

    @app.get("/orgs/{org_id}/barcode/{barcode}")
    def _plain(org_id: str, barcode: str) -> None: ...

    app.include_router(invites)
    return app


def test_an_app_whose_secret_routes_the_scrub_covers_has_no_problems() -> None:
    assert secret_path_route_problems(_app()) == []


def test_an_app_served_under_a_root_path_has_no_problems() -> None:
    assert secret_path_route_problems(_app("/api")) == []


def test_routes_the_app_never_registers_fail_every_secret_route_and_only_those() -> None:
    with patch("platform_shared.testing.secret_path_routes.register_secret_path_routes"):
        assert secret_path_route_problems(_app("/api")) == _EVERY_SECRET_ROUTE


def test_hooks_that_leave_the_value_in_fail_every_secret_route() -> None:
    with (
        patch("platform_shared.core.observability.scrub_span_paths", lambda span, _hint: span),
        patch("platform_shared.core.observability.scrub_event_paths", lambda event, _hint: event),
    ):
        assert secret_path_route_problems(_app("/api")) == _EVERY_SECRET_ROUTE
