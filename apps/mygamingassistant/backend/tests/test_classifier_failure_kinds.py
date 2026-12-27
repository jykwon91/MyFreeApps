"""The grid classifier tells a passing outage from a bad chapter from a config fault.

It routes on the shared mapper's reading of the SDK error (its class, HTTP status and ``error.type``), and
reports Anthropic's own ``error.type`` as the error code."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import anthropic
import httpx
import pytest
from sqlalchemy.exc import OperationalError
from sqlalchemy.ext.asyncio import AsyncSession

from platform_shared.extraction.anthropic_errors import AnthropicFailureKind, map_anthropic_error

from app.core.classifier_access_limits import MODEL_CHECK_MAX_RETRIES, MODEL_CHECK_TIMEOUT_SECONDS
from app.services.classification.classifier_access import retrieve_model
from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.classification.classifier_failure_kinds import failure_kind_for
from app.services.classification.grid_classifier import classify_frames_for_lineup_decision

from async_anthropic_mock import CLASSIFIER_CALL_PATCH, async_anthropic_client

_REQUEST = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
_FRAMES = [b"\x89PNG\r\n\x1a\n"] * 3
# Bound at import, before conftest's autouse fixture stubs the module attribute.
_REAL_RETRIEVE_MODEL = retrieve_model


def _status_error(
    cls: type[anthropic.APIStatusError], status: int, error_type: str = "x"
) -> anthropic.APIStatusError:
    body = {"type": "error", "error": {"type": error_type, "message": "failed"}}
    return cls("failed", response=httpx.Response(status, request=_REQUEST, json=body), body=body)


@pytest.mark.parametrize(
    ("exc", "kind"),
    [
        (_status_error(anthropic.RateLimitError, 429), ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.InternalServerError, 500), ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.OverloadedError, 529), ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.RequestTimeoutError, 408), ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.ConflictError, 409), ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.ClientClosedRequestError, 499), ClassifierFailureKind.TRANSIENT),
        (anthropic.APIConnectionError(request=_REQUEST), ClassifierFailureKind.TRANSIENT),
        (anthropic.APITimeoutError(request=_REQUEST), ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.BadRequestError, 400), ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.RequestTooLargeError, 413), ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.UnprocessableEntityError, 422), ClassifierFailureKind.CHAPTER),
        # MGA's rule: a 4xx the shared mapper leaves UPSTREAM still counts against the chapter.
        (_status_error(anthropic.PreconditionFailedError, 412), ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.RequestHeaderFieldsTooLargeError, 431), ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.AuthenticationError, 401), ClassifierFailureKind.CONFIG),
        (_status_error(anthropic.PaymentRequiredError, 402), ClassifierFailureKind.CONFIG),
        # Routed on the body's error type whatever the status code.
        (_status_error(anthropic.BadRequestError, 400, "billing_error"), ClassifierFailureKind.CONFIG),
        (_status_error(anthropic.APIStatusError, 418, "authentication_error"), ClassifierFailureKind.CONFIG),
        (_status_error(anthropic.BadRequestError, 400, "permission_error"), ClassifierFailureKind.CONFIG),
        (_status_error(anthropic.BadRequestError, 400, "not_found_error"), ClassifierFailureKind.CONFIG),
        (_status_error(anthropic.PermissionDeniedError, 403), ClassifierFailureKind.CONFIG),
        (_status_error(anthropic.NotFoundError, 404), ClassifierFailureKind.CONFIG),
    ],
)
def test_each_api_error_maps_to_its_kind(exc: anthropic.APIError, kind: ClassifierFailureKind) -> None:
    assert failure_kind_for(map_anthropic_error(exc, log_prefix="test")) is kind


async def _classify(db: AsyncSession, *, api_key: str = "sk-test", raises: Exception | None = None, text: str = ""):
    with (
        patch("app.services.classification.grid_classifier.settings") as settings,
        patch(CLASSIFIER_CALL_PATCH) as client_cls,
    ):
        settings.anthropic_api_key = api_key
        settings.claude_classifier_model = "claude-haiku-4-5-20251001"
        client = async_anthropic_client()
        client_cls.return_value = client
        if raises is not None:
            client.messages.create.side_effect = raises
        else:
            client.messages.create.return_value = MagicMock(content=[MagicMock(text=text)])
        return await classify_frames_for_lineup_decision(db, frames=_FRAMES, chapter_title="A", attribution_author="T")


@pytest.mark.asyncio
@pytest.mark.parametrize("answer", ["not json", "[1, 2]", "null", "3", '"lineup"'])
async def test_an_answer_that_is_not_a_json_object_is_the_chapters_failure(db: AsyncSession, answer: str) -> None:
    result = await _classify(db, text=answer)
    assert (result.success, result.error_codes, result.failure_kind) == (
        False, ["json_parse_error"], ClassifierFailureKind.CHAPTER,
    )


@pytest.mark.asyncio
async def test_a_failure_processing_a_received_answer_is_the_chapters(db: AsyncSession) -> None:
    with patch(
        "app.services.classification.grid_classifier.check_game_map_consistency", side_effect=KeyError("map")
    ):
        result = await _classify(db, text='{"is_lineup": true}')
    assert (result.success, result.error_codes, result.failure_kind) == (
        False, ["response_processing_error"], ClassifierFailureKind.CHAPTER,
    )


@pytest.mark.asyncio
async def test_an_overloaded_api_is_transient(db: AsyncSession) -> None:
    result = await _classify(db, raises=_status_error(anthropic.InternalServerError, 529))
    assert (result.success, result.failure_kind) == (False, ClassifierFailureKind.TRANSIENT)


def test_a_429_stays_rate_limited_whatever_error_type_it_carries() -> None:
    """The status class decides first: a 429 whose body says authentication_error is still a passing outage."""
    exc = _status_error(anthropic.RateLimitError, 429, "authentication_error")
    failure = map_anthropic_error(exc, log_prefix="test")
    assert failure.kind is AnthropicFailureKind.RATE_LIMITED
    assert failure_kind_for(failure) is ClassifierFailureKind.TRANSIENT


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("exc", "error_type"),
    [
        (_status_error(anthropic.BadRequestError, 400, "invalid_request_error"), "invalid_request_error"),
        (_status_error(anthropic.RequestTooLargeError, 413, "request_too_large"), "request_too_large"),
        (_status_error(anthropic.PreconditionFailedError, 412, "made_up_error"), "made_up_error"),
        (_status_error(anthropic.RateLimitError, 429, "rate_limit_error"), "rate_limit_error"),
        (_status_error(anthropic.AuthenticationError, 401, "authentication_error"), "authentication_error"),
    ],
)
async def test_the_error_code_is_the_error_type_anthropic_returned(
    db: AsyncSession, exc: anthropic.APIStatusError, error_type: str
) -> None:
    result = await _classify(db, raises=exc)
    assert result.error_codes == [error_type]


@pytest.mark.asyncio
async def test_a_refused_key_or_no_key_is_a_config_fault(db: AsyncSession) -> None:
    refused = await _classify(db, raises=_status_error(anthropic.AuthenticationError, 401))
    missing = await _classify(db, api_key="")
    assert refused.failure_kind is ClassifierFailureKind.CONFIG
    assert (missing.error_codes, missing.failure_kind) == (["missing_api_key"], ClassifierFailureKind.CONFIG)


@pytest.mark.asyncio
async def test_a_database_error_processing_the_answer_is_re_raised(db: AsyncSession) -> None:
    """Its transaction is aborted, so no CHAPTER outcome could be recorded: the claim's lease bounds it."""
    with (
        patch(
            "app.services.classification.grid_classifier.resolve_slugs",
            side_effect=OperationalError("SELECT 1", {}, Exception("connection lost")),
        ),
        pytest.raises(OperationalError),
    ):
        await _classify(db, text='{"is_lineup": true}')


@pytest.mark.asyncio
async def test_the_model_check_asks_for_the_model_on_a_short_budget_and_closes_its_client() -> None:
    client = MagicMock()
    client.models.retrieve = AsyncMock(return_value=None)
    opened = MagicMock()
    opened.__aenter__ = AsyncMock(return_value=client)
    opened.__aexit__ = AsyncMock(return_value=None)
    with patch("app.services.classification.classifier_access.anthropic.AsyncAnthropic", return_value=opened) as cls:
        await _REAL_RETRIEVE_MODEL("sk-test", "claude-x")

    cls.assert_called_once_with(
        api_key="sk-test", timeout=MODEL_CHECK_TIMEOUT_SECONDS, max_retries=MODEL_CHECK_MAX_RETRIES
    )
    client.models.retrieve.assert_awaited_once_with("claude-x")
    opened.__aexit__.assert_awaited_once()
    assert MODEL_CHECK_TIMEOUT_SECONDS <= 30 and MODEL_CHECK_MAX_RETRIES <= 1


@pytest.mark.asyncio
async def test_the_model_check_raises_the_sdk_error_and_still_closes_its_client() -> None:
    refused = _status_error(anthropic.AuthenticationError, 401, "authentication_error")
    client = MagicMock()
    client.models.retrieve = AsyncMock(side_effect=refused)
    opened = MagicMock()
    opened.__aenter__ = AsyncMock(return_value=client)
    opened.__aexit__ = AsyncMock(return_value=None)
    with (
        patch("app.services.classification.classifier_access.anthropic.AsyncAnthropic", return_value=opened),
        pytest.raises(anthropic.AuthenticationError),
    ):
        await _REAL_RETRIEVE_MODEL("sk-test", "claude-x")
    opened.__aexit__.assert_awaited_once()
