"""The grid classifier tells a passing outage from a bad chapter from a config fault, by exception class."""
from __future__ import annotations

from unittest.mock import MagicMock, patch

import anthropic
import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.classification.classifier_failure_kinds import failure_kind_for
from app.services.classification.grid_classifier import classify_frames_for_lineup_decision

_REQUEST = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
_FRAMES = [b"\x89PNG\r\n\x1a\n"] * 3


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
    assert failure_kind_for(exc) is kind


async def _classify(db: AsyncSession, *, api_key: str = "sk-test", raises: Exception | None = None, text: str = ""):
    with (
        patch("app.services.classification.grid_classifier.settings") as settings,
        patch("app.services.classification.grid_classifier.anthropic.Anthropic") as client_cls,
    ):
        settings.anthropic_api_key = api_key
        settings.claude_classifier_model = "claude-haiku-4-5-20251001"
        client = MagicMock()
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


@pytest.mark.asyncio
async def test_a_refused_key_or_no_key_is_a_config_fault(db: AsyncSession) -> None:
    refused = await _classify(db, raises=_status_error(anthropic.AuthenticationError, 401))
    missing = await _classify(db, api_key="")
    assert refused.failure_kind is ClassifierFailureKind.CONFIG
    assert (missing.error_codes, missing.failure_kind) == (["missing_api_key"], ClassifierFailureKind.CONFIG)
