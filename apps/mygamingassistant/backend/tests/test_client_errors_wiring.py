"""The app mounts platform_shared's ``POST /errors`` on its own model and session.

The route's behaviour (validation, rate limits, scrubbing, retention) is tested in
packages/shared-backend/tests/test_client_errors_router.py.
"""
import httpx
import pytest

from app.core.client_error_body_cap import CLIENT_ERRORS_MAX_BODY_BYTES, DETAIL_CLIENT_ERROR_BODY_TOO_LARGE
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


def test_reports_name_the_user_and_go_with_their_account() -> None:
    column = ClientErrorReport.__table__.c.user_id
    [foreign_key] = column.foreign_keys
    assert column.nullable
    assert foreign_key.column.table.name == "user"
    assert foreign_key.ondelete == "CASCADE"


async def test_a_body_over_the_edge_cap_is_413_in_the_app() -> None:
    """The edge's cap holds here too, before anything parses the body."""
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        response = await client.post(
            CLIENT_ERRORS_PATH,
            content=b"{" + b" " * CLIENT_ERRORS_MAX_BODY_BYTES + b"}",
            headers={"Content-Type": "application/json"},
        )
    assert response.status_code == 413
    assert response.json()["detail"] == DETAIL_CLIENT_ERROR_BODY_TOO_LARGE
