"""The lockout check on JSON logins refuses locked accounts and ignores bad bodies."""
import json
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from platform_shared.core.auth_events import AuthEventType
from platform_shared.core.rate_limit import make_check_account_not_locked, make_check_json_login_not_locked


def _request(body: bytes, content_type: bytes | None = b"application/json") -> Request:
    async def receive() -> dict[str, Any]:
        return {"type": "http.request", "body": body, "more_body": False}

    headers = [] if content_type is None else [(b"content-type", content_type)]
    return Request({"type": "http", "method": "POST", "headers": headers, "path": "/"}, receive)


@pytest.mark.parametrize(
    "body",
    [b"", b"{truncated", b"[1, 2]", b'"text"', b'{"email": 7}', b'{"email": ""}', b"\xff\xfe"],
    ids=["empty", "truncated", "list", "scalar", "number", "blank", "not-utf8"],
)
@pytest.mark.asyncio
async def test_a_body_naming_no_account_passes_through_to_validation(body: bytes) -> None:
    lookup = AsyncMock()
    await make_check_json_login_not_locked(lookup)(_request(body), MagicMock())
    lookup.assert_not_awaited()


@pytest.mark.asyncio
async def test_a_locked_account_is_refused_and_recorded() -> None:
    user = SimpleNamespace(id="user", locked_until=datetime.now(timezone.utc) + timedelta(hours=1))
    db = MagicMock(commit=AsyncMock())
    with patch("platform_shared.core.rate_limit.log_auth_event", AsyncMock()) as logged:
        with pytest.raises(HTTPException) as refused:
            await make_check_json_login_not_locked(AsyncMock(return_value=user))(
                _request(b'{"email": "a@example.com"}'), db,
            )
    assert refused.value.status_code == 429
    assert logged.await_args.kwargs["event_type"] == AuthEventType.LOGIN_BLOCKED_LOCKED
    db.commit.assert_awaited_once()


@pytest.mark.parametrize(
    "user",
    [None, SimpleNamespace(id="user", locked_until=None)],
    ids=["unknown", "not-locked"],
)
@pytest.mark.asyncio
async def test_an_account_that_isnt_locked_passes(user: Any) -> None:
    await make_check_json_login_not_locked(AsyncMock(return_value=user))(
        _request(b'{"email": "a@example.com"}'), MagicMock(),
    )


@pytest.mark.parametrize("content_type", [None, b"text/plain", b"application/x-www-form-urlencoded", b"application/jsonl"])
@pytest.mark.asyncio
async def test_a_body_fastapi_would_not_parse_as_json_is_not_read(content_type: bytes | None) -> None:
    """``text/plain`` (or no type) with a surrogate email was read by ``request.json()`` here and ended in a 500 at the lookup."""
    lookup = AsyncMock()
    body = ('{"email": "a' + chr(92) + 'ud800@example.com"}').encode()

    await make_check_json_login_not_locked(lookup)(_request(body, content_type), MagicMock())

    lookup.assert_not_awaited()


@pytest.mark.parametrize("email", ["a\0b@example.com", "a\ud800@example.com"], ids=["nul", "half a surrogate pair"])
@pytest.mark.asyncio
async def test_an_email_the_database_refuses_is_left_to_the_login(email: str) -> None:
    """Every app runs these checks before the login, so a lookup here was a 500 before the login could refuse it."""
    lookup = AsyncMock()
    request = _request(json.dumps({"email": email}).encode())

    await make_check_json_login_not_locked(lookup)(request, MagicMock())
    await make_check_account_not_locked(lookup)(SimpleNamespace(username=email), MagicMock(), request)

    lookup.assert_not_awaited()
