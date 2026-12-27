"""Every classifier reports a failed Anthropic call through the shared error mapping.

A rejection gives ``error_codes=[error.type]``, the status, and the failure kind the mapper assigns, so the
repeated-4xx streak and the failure kinds apply to all six classifiers alike. Codes come from the error's
type and status, never from message text.
"""
from __future__ import annotations

import logging
import re
from collections.abc import Awaitable, Callable
from unittest.mock import patch

import anthropic
import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.repositories.game import lineup_repo
from app.services.classification.aim_timing_classifier import classify_aim_timing_from_frames
from app.services.classification.classifier_failure_kind import ClassifierFailureKind
from app.services.classification.grid_classifier import classify_frames_for_lineup_decision
from app.services.classification.single_image_classifier import classify_lineup
from app.services.classification.stand_timing_classifier import classify_stand_timing_from_frames
from app.services.classification.throw_technique_classifier import classify_throw_technique_from_frames
from app.services.classification.throw_timing_classifier import classify_throw_timing_from_frames

from async_anthropic_mock import CLASSIFIER_CALL_PATCH, async_anthropic_client

_REQUEST = httpx.Request("POST", "https://api.anthropic.com/v1/messages")
_PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
_FRAMES = {"frames": [_PNG] * 3, "frame_timestamps": [1.0, 2.0, 3.0], "chapter_title": "A", "chapter_duration": 10.0}
_PREFIX = "app.services.classification"

Runner = Callable[[AsyncSession], Awaitable[object]]


def _from_frames(function: Callable[..., Awaitable[object]]) -> Runner:
    async def run(db: AsyncSession) -> object:
        return await function(**_FRAMES)

    return run


async def _grid(db: AsyncSession) -> object:
    return await classify_frames_for_lineup_decision(
        db, frames=_FRAMES["frames"], chapter_title="A", attribution_author="T"
    )


async def _single_image(db: AsyncSession) -> object:
    lineup = await lineup_repo.create_lineup(
        db,
        {
            "title": "t", "status": "pending_review",
            "stand_screenshot_url": "pending/v/0-stand.png", "aim_screenshot_url": "pending/v/0-aim.png",
        },
    )
    with patch(f"{_PREFIX}.single_image_classifier.fetch_screenshot_bytes", return_value=_PNG):
        return await classify_lineup(db, lineup.id)


_CLASSIFIERS: dict[str, tuple[str, Runner]] = {
    "grid": ("grid_classifier", _grid),
    "single_image": ("single_image_classifier", _single_image),
    "throw_timing": ("throw_timing_classifier", _from_frames(classify_throw_timing_from_frames)),
    "stand_timing": ("stand_timing_classifier", _from_frames(classify_stand_timing_from_frames)),
    "aim_timing": ("aim_timing_classifier", _from_frames(classify_aim_timing_from_frames)),
    "throw_technique": ("throw_technique_classifier", _from_frames(classify_throw_technique_from_frames)),
}


def _status_error(cls: type[anthropic.APIStatusError], status: int, error_type: str | None) -> anthropic.APIStatusError:
    body = {"type": "error", "error": {"type": error_type, "message": "failed"}} if error_type else {"message": "failed"}
    return cls("failed", response=httpx.Response(status, request=_REQUEST, json=body), body=body)


async def _fail_with(db: AsyncSession, name: str, exc: Exception):
    module, run = _CLASSIFIERS[name]
    with patch(f"{_PREFIX}.{module}.settings") as settings, patch(CLASSIFIER_CALL_PATCH) as client_cls:
        settings.anthropic_api_key = "sk-test"
        settings.claude_classifier_model = "claude-haiku-4-5-20251001"
        client_cls.return_value = async_anthropic_client()
        client_cls.return_value.messages.create.side_effect = exc
        return await run(db)


_ALL = pytest.mark.parametrize("name", list(_CLASSIFIERS))


@pytest.mark.asyncio
@_ALL
@pytest.mark.parametrize(
    ("exc", "error_code", "status", "kind"),
    [
        (_status_error(anthropic.BadRequestError, 400, "invalid_request_error"), "invalid_request_error", 400, ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.RequestTooLargeError, 413, "request_too_large"), "request_too_large", 413, ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.AuthenticationError, 401, "authentication_error"), "authentication_error", 401, ClassifierFailureKind.CONFIG),
        (_status_error(anthropic.BadRequestError, 400, "billing_error"), "billing_error", 400, ClassifierFailureKind.CONFIG),
        (_status_error(anthropic.RateLimitError, 429, "rate_limit_error"), "rate_limit_error", 429, ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.RateLimitError, 429, "authentication_error"), "authentication_error", 429, ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.OverloadedError, 529, "overloaded_error"), "overloaded_error", 529, ClassifierFailureKind.TRANSIENT),
        # No error type in the body: the status names the code.
        (_status_error(anthropic.BadRequestError, 400, None), "http_400", 400, ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.InternalServerError, 500, None), "http_500", 500, ClassifierFailureKind.TRANSIENT),
    ],
)
async def test_a_status_error_gives_its_type_status_and_the_mappers_kind(
    db: AsyncSession, name: str, exc: anthropic.APIStatusError, error_code: str, status: int, kind: ClassifierFailureKind
) -> None:
    result = await _fail_with(db, name, exc)

    assert result.success is False
    assert (result.error_codes, result.api_status, result.failure_kind) == ([error_code], status, kind)


@pytest.mark.asyncio
@_ALL
async def test_a_transport_failure_is_transient_with_no_status(db: AsyncSession, name: str) -> None:
    result = await _fail_with(db, name, anthropic.APIConnectionError(request=_REQUEST))

    assert (result.error_codes, result.api_status, result.failure_kind) == (
        ["connection_error"], None, ClassifierFailureKind.TRANSIENT,
    )


@pytest.mark.asyncio
@_ALL
async def test_the_error_code_never_comes_from_the_message_text(db: AsyncSession, name: str) -> None:
    exc = _status_error(anthropic.BadRequestError, 400, "invalid_request_error")
    exc.message = "authentication_error: your credit balance is too low"

    result = await _fail_with(db, name, exc)

    assert result.error_codes == ["invalid_request_error"]
    assert result.failure_kind is ClassifierFailureKind.CHAPTER


_ITEM = {
    "grid": r"chapter='A'",
    "single_image": r"lineup_id=UUID\('[0-9a-f-]{36}'\)",
    "throw_timing": r"chapter='A'",
    "stand_timing": r"chapter='A'",
    "aim_timing": r"chapter='A'",
    "throw_technique": r"chapter='A'",
}


@pytest.mark.asyncio
@_ALL
async def test_the_failure_log_names_the_chapter_or_lineup_but_not_the_message(
    db: AsyncSession, name: str, caplog: pytest.LogCaptureFixture
) -> None:
    exc = _status_error(anthropic.RateLimitError, 429, "rate_limit_error")
    exc.message = "secret message text"

    with caplog.at_level(logging.WARNING, logger=f"{_PREFIX}.{_CLASSIFIERS[name][0]}"):
        await _fail_with(db, name, exc)

    [record] = [r for r in caplog.records if "classifier call failed" in r.getMessage()]
    assert record.name == f"{_PREFIX}.{_CLASSIFIERS[name][0]}"
    assert re.search(_ITEM[name], record.getMessage())
    assert "error_type=rate_limit_error status=429" in record.getMessage()
    assert "secret message text" not in caplog.text
