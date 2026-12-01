"""The app mounts platform_shared's ``POST /errors`` on its own model and session.

The route's behaviour (validation, rate limits, scrubbing, retention) is tested in
packages/shared-backend/tests/test_client_errors_router.py.
"""
import httpx
import pytest

from app.core.config import settings
from app.main import app
from app.models.system.client_error_report import ClientErrorReport
from platform_shared.api.client_errors_router import CLIENT_ERRORS_PATH


def test_the_error_route_is_mounted_for_post() -> None:
    operation = app.openapi()["paths"][CLIENT_ERRORS_PATH]["post"]
    assert operation["operationId"].startswith("report_client_error")


@pytest.mark.parametrize("headers", [{}, {"Authorization": "Bearer not-a-real-token"}], ids=["no token", "bad token"])
async def test_a_signed_out_phone_is_not_turned_away(headers: dict[str, str]) -> None:
    """The sign-up captcha fails before sign-in, so no token or a dead one must not be a 401.

    An empty body gets as far as validation, so nothing is written.
    """
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(CLIENT_ERRORS_PATH, json={}, headers=headers)
    assert response.status_code == 422


@pytest.mark.parametrize(
    ("headers", "expected"),
    [
        ({}, 415),
        ({"Content-Type": "text/plain"}, 415),
        ({"Content-Type": "application/json", "Origin": "https://elsewhere.example"}, 403),
        ({"Content-Type": "application/json", "Origin": settings.cors_origins[0]}, 422),
    ],
    ids=["no content type", "text", "another site", "the app's website"],
)
async def test_only_json_from_the_apps_own_website_gets_through(headers: dict[str, str], expected: int) -> None:
    """A page on another site could post a body that isn't JSON with no CORS preflight.

    The app's own website gets as far as validation: its empty body is refused there, so nothing is written.
    """
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(CLIENT_ERRORS_PATH, content=b"{}", headers=headers)
    assert response.status_code == expected


def test_reports_name_the_user_and_go_with_their_account() -> None:
    column = ClientErrorReport.__table__.c.user_id
    [foreign_key] = column.foreign_keys
    assert column.nullable
    assert foreign_key.column.table.name == "user"
    assert foreign_key.ondelete == "CASCADE"

