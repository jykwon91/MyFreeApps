"""Route-level contract for /plaid.

Services are mocked (their behaviour is in the ``test_plaid_*_service``
files). Pinned here: each service failure maps to its status (404 not found,
409 login_required, 422 bad connection, 502 Plaid down, 503 not set up), a
connect and a reconnect queue the first sync, a webhook with a bad signature
is a 401 and never reaches the handler, and a verified sync webhook queues a
sync of the item it names.
"""
from __future__ import annotations

import datetime as _dt
import re
import uuid
from collections.abc import Iterator
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient
from platform_shared.core.auth_messages import RATE_LIMIT_GENERIC_DETAIL

from app.api import plaid as plaid_routes
from app.core.plaid_constants import (
    PLAID_DISCONNECTS_PER_HOUR,
    PLAID_LINK_TOKENS_PER_HOUR,
    PLAID_SYNC_TRIGGERS_PER_HOUR,
)
from app.core.context import RequestContext
from app.core.permissions import current_org_member, reject_demo_org_write
from app.core.plaid_not_configured_error import PlaidNotConfiguredError
from app.main import app
from app.models.organization.organization_member import OrgRole
from app.schemas.plaid.plaid_item_response import PlaidItemResponse
from app.schemas.plaid.plaid_link_token_response import PlaidLinkTokenResponse
from app.schemas.plaid.plaid_sync_result import PlaidSyncResult
from app.schemas.plaid.plaid_webhook_follow_up import PlaidWebhookFollowUp
from app.services.plaid.invalid_plaid_connection_error import InvalidPlaidConnectionError
from app.services.plaid.plaid_api_error import PlaidApiError
from app.services.plaid.plaid_item_not_found_error import PlaidItemNotFoundError
from app.services.plaid.plaid_login_required_error import PlaidLoginRequiredError
from app.services.plaid.plaid_webhook_verification_error import PlaidWebhookVerificationError

_ITEMS = "app.api.plaid.plaid_item_service"
_SYNC = "app.api.plaid.plaid_sync_service"
_HOLDINGS = "app.api.plaid.plaid_holdings_sync_service"
_VERIFY = "app.api.plaid.plaid_webhook_verifier.verify"
_HANDLE = "app.api.plaid.plaid_webhook_service.handle"
_ITEM_ID = uuid.uuid4()
_CONNECT_BODY = {"public_token": "public-sandbox-1", "accounts": [{"plaid_account_id": "acc-1"}]}
_OUTAGE = PlaidApiError(
    endpoint="/item/public_token/exchange", status_code=500, error_type="API_ERROR",
    error_code="INTERNAL_SERVER_ERROR", request_id="r",
)


def _item() -> PlaidItemResponse:
    return PlaidItemResponse(
        id=_ITEM_ID, institution_name="Chase", status="active", error_code=None,
        last_synced_at=None, account_count=1, created_at=_dt.datetime(2026, 11, 23, tzinfo=_dt.timezone.utc),
    )


@pytest.fixture()
def client() -> Iterator[TestClient]:
    ctx = RequestContext(organization_id=uuid.uuid4(), user_id=uuid.uuid4(), org_role=OrgRole.OWNER)
    app.dependency_overrides[reject_demo_org_write] = lambda: ctx
    app.dependency_overrides[current_org_member] = lambda: ctx
    plaid_routes._sync_limiter.reset()
    plaid_routes._link_token_limiter.reset()
    plaid_routes._disconnect_limiter.reset()
    plaid_routes._webhook_limiter.reset()
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


class TestLinkToken:
    def test_returns_the_token(self, client: TestClient) -> None:
        token = PlaidLinkTokenResponse(
            link_token="link-1", expiration=_dt.datetime(2026, 11, 23, tzinfo=_dt.timezone.utc),
        )
        with patch(f"{_ITEMS}.create_link_token", AsyncMock(return_value=token)):
            response = client.post("/plaid/link-token", json={})
        assert response.status_code == 200
        assert response.json()["link_token"] == "link-1"

    def test_not_set_up_is_a_503(self, client: TestClient) -> None:
        with patch(f"{_ITEMS}.create_link_token", AsyncMock(side_effect=PlaidNotConfiguredError("x"))):
            assert client.post("/plaid/link-token", json={}).status_code == 503

    def test_plaid_down_is_a_502_in_plain_words(self, client: TestClient) -> None:
        with patch(f"{_ITEMS}.create_link_token", AsyncMock(side_effect=_OUTAGE)):
            response = client.post("/plaid/link-token", json={})
        assert response.status_code == 502
        assert "INTERNAL_SERVER_ERROR" not in response.text

    @pytest.mark.parametrize(
        ("error_type", "error_code"),
        [
            ("INVALID_REQUEST", "INVALID_FIELD"),
            ("INVALID_REQUEST", "INVALID_CONFIGURATION"),
            ("INVALID_INPUT", "INVALID_API_KEYS"),
            ("INVALID_INPUT", "UNAUTHORIZED_ENVIRONMENT"),
            ("INVALID_INPUT", "INVALID_PRODUCT"),
        ],
    )
    def test_a_setup_fault_is_a_503_logged_at_error(
        self, client: TestClient, caplog: pytest.LogCaptureFixture, error_type: str, error_code: str,
    ) -> None:
        refused = PlaidApiError(
            endpoint="/link/token/create", status_code=400, error_type=error_type,
            error_code=error_code, request_id="req-9",
        )
        with patch(f"{_ITEMS}.create_link_token", AsyncMock(side_effect=refused)):
            response = client.post("/plaid/link-token", json={"platform": "android"})
        assert response.status_code == 503
        assert response.json()["detail"] == plaid_routes._NOT_CONFIGURED
        errors = [r for r in caplog.records if r.levelname == "ERROR" and r.name == "app.api.plaid"]
        assert len(errors) == 1
        message = errors[0].getMessage()
        assert f"error_type={error_type} error_code={error_code}" in message
        assert "request_id=req-9" in message
        assert "platform=android" in message

    def test_add_investments_is_passed_through(self, client: TestClient) -> None:
        token = PlaidLinkTokenResponse(
            link_token="link-2", expiration=_dt.datetime(2026, 11, 23, tzinfo=_dt.timezone.utc),
        )
        create = AsyncMock(return_value=token)
        with patch(f"{_ITEMS}.create_link_token", create):
            response = client.post(
                "/plaid/link-token", json={"item_id": str(_ITEM_ID), "add_investments": True},
            )
        assert response.status_code == 200
        assert create.await_args.kwargs["add_investments"] is True
        assert create.await_args.kwargs["item_id"] == _ITEM_ID

    def test_the_website_is_the_default_platform(self, client: TestClient) -> None:
        token = PlaidLinkTokenResponse(
            link_token="link-3", expiration=_dt.datetime(2026, 11, 23, tzinfo=_dt.timezone.utc),
        )
        create = AsyncMock(return_value=token)
        with patch(f"{_ITEMS}.create_link_token", create):
            assert client.post("/plaid/link-token", json={}).status_code == 200
        assert create.await_args.kwargs["platform"] == "web"

    @pytest.mark.parametrize("platform", ["ios", "android"])
    def test_the_phone_says_which_platform_it_is(self, client: TestClient, platform: str) -> None:
        token = PlaidLinkTokenResponse(
            link_token="link-4", expiration=_dt.datetime(2026, 11, 23, tzinfo=_dt.timezone.utc),
        )
        create = AsyncMock(return_value=token)
        with patch(f"{_ITEMS}.create_link_token", create):
            assert client.post("/plaid/link-token", json={"platform": platform}).status_code == 200
        assert create.await_args.kwargs["platform"] == platform

    def test_an_unknown_platform_is_a_422(self, client: TestClient) -> None:
        create = AsyncMock()
        with patch(f"{_ITEMS}.create_link_token", create):
            assert client.post("/plaid/link-token", json={"platform": "desktop"}).status_code == 422
        create.assert_not_awaited()

    def test_add_investments_without_an_item_is_a_422(self, client: TestClient) -> None:
        assert client.post("/plaid/link-token", json={"add_investments": True}).status_code == 422

    def test_add_investments_when_this_plaid_account_lacks_it_is_a_plain_503(
        self, client: TestClient,
    ) -> None:
        refused = PlaidApiError(
            endpoint="/link/token/create", status_code=400, error_type="INVALID_INPUT",
            error_code="INVALID_PRODUCT", request_id="r",
        )
        with patch(f"{_ITEMS}.create_link_token", AsyncMock(side_effect=refused)):
            response = client.post(
                "/plaid/link-token", json={"item_id": str(_ITEM_ID), "add_investments": True},
            )
        assert response.status_code == 503
        assert response.json()["detail"] == plaid_routes._INVESTMENTS_UNAVAILABLE
        assert "INVALID_PRODUCT" not in response.text

    def test_the_investments_503_detail_is_the_one_the_website_tells_apart(self) -> None:
        # The website tells this 503 from a setup 503 by its detail, so the two must not drift.
        constants = (
            Path(__file__).parents[2] / "api-client" / "src" / "constants" / "plaidNotConfigured.ts"
        ).read_text()
        match = re.search(r'PLAID_INVESTMENTS_UNAVAILABLE_DETAIL = "([^"]+)"', constants)
        assert match is not None
        assert match.group(1) == plaid_routes._INVESTMENTS_UNAVAILABLE
        assert plaid_routes._INVESTMENTS_UNAVAILABLE != plaid_routes._NOT_CONFIGURED

    def test_reconnecting_someone_elses_item_is_a_404(self, client: TestClient) -> None:
        with patch(f"{_ITEMS}.create_link_token", AsyncMock(side_effect=PlaidItemNotFoundError("x"))):
            assert client.post("/plaid/link-token", json={"item_id": str(_ITEM_ID)}).status_code == 404


class TestConnect:
    def test_connect_answers_201_and_queues_the_first_sync(self, client: TestClient) -> None:
        sync = AsyncMock()
        with patch(f"{_ITEMS}.connect", AsyncMock(return_value=_item())), patch(f"{_SYNC}.sync_item_in_background", sync):
            response = client.post("/plaid/items", json=_CONNECT_BODY)
        assert response.status_code == 201
        assert response.json()["institution_name"] == "Chase"
        sync.assert_awaited_once_with(_ITEM_ID)

    def test_no_accounts_is_a_422(self, client: TestClient) -> None:
        assert client.post("/plaid/items", json={"public_token": "p", "accounts": []}).status_code == 422

    def test_the_same_bank_account_twice_is_a_422(self, client: TestClient) -> None:
        body = {"public_token": "p", "accounts": [{"plaid_account_id": "a"}, {"plaid_account_id": "a"}]}
        assert client.post("/plaid/items", json=body).status_code == 422

    def test_an_unknown_scope_is_a_422(self, client: TestClient) -> None:
        body = {"public_token": "p", "accounts": [{"plaid_account_id": "a", "default_transaction_scope": "mine"}]}
        assert client.post("/plaid/items", json=body).status_code == 422

    def test_a_bad_connection_is_a_422_with_the_reason(self, client: TestClient) -> None:
        refusal = InvalidPlaidConnectionError("This bank connection is already saved")
        with patch(f"{_ITEMS}.connect", AsyncMock(side_effect=refusal)):
            response = client.post("/plaid/items", json=_CONNECT_BODY)
        assert response.status_code == 422
        assert response.json()["detail"] == "This bank connection is already saved"

    def test_plaid_down_is_a_502(self, client: TestClient) -> None:
        with patch(f"{_ITEMS}.connect", AsyncMock(side_effect=_OUTAGE)):
            assert client.post("/plaid/items", json=_CONNECT_BODY).status_code == 502


class TestSyncReconnectDisconnect:
    def test_sync_now_returns_the_counts(self, client: TestClient) -> None:
        result = PlaidSyncResult(added=3, modified=1, removed=0, matched_existing=2, transfers_matched=1, status="active")
        with patch(f"{_SYNC}.sync_for_user", AsyncMock(return_value=result)):
            response = client.post(f"/plaid/items/{_ITEM_ID}/sync")
        assert response.status_code == 200
        assert response.json()["added"] == 3

    def test_sync_now_on_an_item_needing_reconnect_is_a_409(self, client: TestClient) -> None:
        with patch(f"{_SYNC}.sync_for_user", AsyncMock(side_effect=PlaidLoginRequiredError("x"))):
            response = client.post(f"/plaid/items/{_ITEM_ID}/sync")
        assert response.status_code == 409
        assert response.json()["detail"] == "login_required"

    def test_sync_now_on_someone_elses_item_is_a_404(self, client: TestClient) -> None:
        with patch(f"{_SYNC}.sync_for_user", AsyncMock(side_effect=PlaidItemNotFoundError("x"))):
            assert client.post(f"/plaid/items/{_ITEM_ID}/sync").status_code == 404

    def test_reconnected_queues_a_sync(self, client: TestClient) -> None:
        sync = AsyncMock()
        with patch(f"{_ITEMS}.mark_reconnected", AsyncMock(return_value=_item())), patch(f"{_SYNC}.sync_item_in_background", sync):
            assert client.post(f"/plaid/items/{_ITEM_ID}/reconnected").status_code == 200
        sync.assert_awaited_once_with(_ITEM_ID)

    def test_disconnect_is_a_204(self, client: TestClient) -> None:
        disconnect = AsyncMock()
        with patch(f"{_ITEMS}.disconnect", disconnect):
            assert client.delete(f"/plaid/items/{_ITEM_ID}").status_code == 204
        disconnect.assert_awaited_once()

    def test_disconnect_while_plaid_is_down_is_a_502(self, client: TestClient) -> None:
        with patch(f"{_ITEMS}.disconnect", AsyncMock(side_effect=_OUTAGE)):
            assert client.delete(f"/plaid/items/{_ITEM_ID}").status_code == 502

    def test_list_returns_the_items(self, client: TestClient) -> None:
        with patch(f"{_ITEMS}.list_items", AsyncMock(return_value=[_item()])):
            response = client.get("/plaid/items")
        assert [i["account_count"] for i in response.json()] == [1]


def _as_user(user_id: uuid.UUID) -> None:
    ctx = RequestContext(organization_id=uuid.uuid4(), user_id=user_id, org_role=OrgRole.OWNER)
    app.dependency_overrides[reject_demo_org_write] = lambda: ctx
    app.dependency_overrides[current_org_member] = lambda: ctx


class TestPerUserLimits:
    """Each route that calls Plaid or queues a sync charges the caller's own budget before any Plaid work."""

    def test_link_token_refuses_past_the_hourly_budget_before_asking_plaid(self, client: TestClient) -> None:
        make = AsyncMock(return_value=PlaidLinkTokenResponse(link_token="link-1", expiration=_dt.datetime(2026, 11, 23, tzinfo=_dt.timezone.utc)))
        with patch(f"{_ITEMS}.create_link_token", make):
            for _ in range(PLAID_LINK_TOKENS_PER_HOUR):
                assert client.post("/plaid/link-token", json={}).status_code == 200
            refused = client.post("/plaid/link-token", json={})
        assert refused.status_code == 429
        assert refused.json()["detail"] == RATE_LIMIT_GENERIC_DETAIL
        assert make.await_count == PLAID_LINK_TOKENS_PER_HOUR

    def test_link_token_budget_is_per_user(self, client: TestClient) -> None:
        make = AsyncMock(return_value=PlaidLinkTokenResponse(link_token="link-1", expiration=_dt.datetime(2026, 11, 23, tzinfo=_dt.timezone.utc)))
        with patch(f"{_ITEMS}.create_link_token", make):
            for _ in range(PLAID_LINK_TOKENS_PER_HOUR):
                client.post("/plaid/link-token", json={})
            assert client.post("/plaid/link-token", json={}).status_code == 429
            _as_user(uuid.uuid4())
            assert client.post("/plaid/link-token", json={}).status_code == 200

    def test_reconnected_refuses_past_the_budget_and_queues_no_sync(self, client: TestClient) -> None:
        sync = AsyncMock()
        mark = AsyncMock(return_value=_item())
        with patch(f"{_ITEMS}.mark_reconnected", mark), patch(f"{_SYNC}.sync_item_in_background", sync):
            for _ in range(PLAID_SYNC_TRIGGERS_PER_HOUR):
                assert client.post(f"/plaid/items/{_ITEM_ID}/reconnected").status_code == 200
            refused = client.post(f"/plaid/items/{_ITEM_ID}/reconnected")
        assert refused.status_code == 429
        assert refused.json()["detail"] == RATE_LIMIT_GENERIC_DETAIL
        assert mark.await_count == PLAID_SYNC_TRIGGERS_PER_HOUR
        assert sync.await_count == PLAID_SYNC_TRIGGERS_PER_HOUR

    def test_reconnected_budget_is_per_user(self, client: TestClient) -> None:
        with patch(f"{_ITEMS}.mark_reconnected", AsyncMock(return_value=_item())), patch(f"{_SYNC}.sync_item_in_background", AsyncMock()):
            for _ in range(PLAID_SYNC_TRIGGERS_PER_HOUR):
                client.post(f"/plaid/items/{_ITEM_ID}/reconnected")
            assert client.post(f"/plaid/items/{_ITEM_ID}/reconnected").status_code == 429
            _as_user(uuid.uuid4())
            assert client.post(f"/plaid/items/{_ITEM_ID}/reconnected").status_code == 200

    def test_sync_now_reconnect_and_connect_spend_one_budget(self, client: TestClient) -> None:
        result = PlaidSyncResult(added=0, modified=0, removed=0, matched_existing=0, transfers_matched=0, status="active")
        connect = AsyncMock(return_value=_item())
        with (
            patch(f"{_SYNC}.sync_for_user", AsyncMock(return_value=result)),
            patch(f"{_ITEMS}.mark_reconnected", AsyncMock(return_value=_item())),
            patch(f"{_ITEMS}.connect", connect),
            patch(f"{_SYNC}.sync_item_in_background", AsyncMock()),
        ):
            for _ in range(PLAID_SYNC_TRIGGERS_PER_HOUR):
                assert client.post(f"/plaid/items/{_ITEM_ID}/sync").status_code == 200
            assert client.post(f"/plaid/items/{_ITEM_ID}/reconnected").status_code == 429
            assert client.post("/plaid/items", json=_CONNECT_BODY).status_code == 429
        connect.assert_not_awaited()

    def test_connect_refuses_past_the_budget_before_spending_the_public_token(self, client: TestClient) -> None:
        connect = AsyncMock(return_value=_item())
        sync = AsyncMock()
        with patch(f"{_ITEMS}.connect", connect), patch(f"{_SYNC}.sync_item_in_background", sync):
            for _ in range(PLAID_SYNC_TRIGGERS_PER_HOUR):
                assert client.post("/plaid/items", json=_CONNECT_BODY).status_code == 201
            refused = client.post("/plaid/items", json=_CONNECT_BODY)
            _as_user(uuid.uuid4())
            other = client.post("/plaid/items", json=_CONNECT_BODY)
        assert refused.status_code == 429
        assert other.status_code == 201
        assert connect.await_count == PLAID_SYNC_TRIGGERS_PER_HOUR + 1
        assert sync.await_count == PLAID_SYNC_TRIGGERS_PER_HOUR + 1

    def test_disconnect_refuses_past_the_budget_before_calling_plaid(self, client: TestClient) -> None:
        disconnect = AsyncMock()
        with patch(f"{_ITEMS}.disconnect", disconnect):
            for _ in range(PLAID_DISCONNECTS_PER_HOUR):
                assert client.delete(f"/plaid/items/{_ITEM_ID}").status_code == 204
            refused = client.delete(f"/plaid/items/{_ITEM_ID}")
            _as_user(uuid.uuid4())
            other = client.delete(f"/plaid/items/{_ITEM_ID}")
        assert refused.status_code == 429
        assert other.status_code == 204
        assert disconnect.await_count == PLAID_DISCONNECTS_PER_HOUR + 1


class TestWebhook:
    def test_a_bad_signature_is_a_401_and_never_handled(self, client: TestClient) -> None:
        handle = AsyncMock()
        with patch(_VERIFY, AsyncMock(side_effect=PlaidWebhookVerificationError("signature check failed"))), patch(_HANDLE, handle):
            response = client.post("/plaid/webhook", content=b"{}", headers={"Plaid-Verification": "x"})
        assert response.status_code == 401
        handle.assert_not_awaited()

    def test_the_exact_body_and_header_are_verified(self, client: TestClient) -> None:
        verify = AsyncMock()
        body = b'{"webhook_type":"ITEM","webhook_code":"LOGIN_REPAIRED","item_id":"i"}'
        with patch(_VERIFY, verify), patch(_HANDLE, AsyncMock(return_value=None)):
            response = client.post("/plaid/webhook", content=body, headers={"Plaid-Verification": "jwt-1"})
        assert response.status_code == 200
        verify.assert_awaited_once_with(body, "jwt-1")

    def test_a_verified_sync_webhook_queues_a_sync(self, client: TestClient) -> None:
        sync = AsyncMock()
        with (
            patch(_VERIFY, AsyncMock()),
            patch(_HANDLE, AsyncMock(return_value=PlaidWebhookFollowUp(item_id=_ITEM_ID))),
            patch(f"{_SYNC}.sync_item_in_background", sync),
        ):
            assert client.post("/plaid/webhook", content=b"{}", headers={"Plaid-Verification": "x"}).status_code == 200
        sync.assert_awaited_once_with(_ITEM_ID)

    def test_a_holdings_webhook_queues_a_holdings_refresh_only(self, client: TestClient) -> None:
        sync = AsyncMock()
        holdings = AsyncMock()
        with (
            patch(_VERIFY, AsyncMock()),
            patch(_HANDLE, AsyncMock(return_value=PlaidWebhookFollowUp(item_id=_ITEM_ID, holdings_only=True))),
            patch(f"{_SYNC}.sync_item_in_background", sync),
            patch(f"{_HOLDINGS}.sync_holdings_in_background", holdings),
        ):
            assert client.post("/plaid/webhook", content=b"{}", headers={"Plaid-Verification": "x"}).status_code == 200
        holdings.assert_awaited_once_with(_ITEM_ID)
        sync.assert_not_awaited()
