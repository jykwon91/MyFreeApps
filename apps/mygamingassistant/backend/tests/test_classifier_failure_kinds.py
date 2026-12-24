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


def _status_error(cls: type[anthropic.APIStatusError], status: int) -> anthropic.APIStatusError:
    response = httpx.Response(status, request=_REQUEST, json={"type": "error", "error": {"type": "x"}})
    return cls("failed", response=response, body=None)


@pytest.mark.parametrize(
    ("exc", "kind"),
    [
        (_status_error(anthropic.RateLimitError, 429), ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.InternalServerError, 500), ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.InternalServerError, 529), ClassifierFailureKind.TRANSIENT),
        (anthropic.APIConnectionError(request=_REQUEST), ClassifierFailureKind.TRANSIENT),
        (anthropic.APITimeoutError(request=_REQUEST), ClassifierFailureKind.TRANSIENT),
        (_status_error(anthropic.BadRequestError, 400), ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.APIStatusError, 413), ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.UnprocessableEntityError, 422), ClassifierFailureKind.CHAPTER),
        (_status_error(anthropic.AuthenticationError, 401), ClassifierFailureKind.CONFIG),
        (_status_error(anthropic.APIStatusError, 402), ClassifierFailureKind.CONFIG),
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
async def test_an_unparseable_answer_is_the_chapters_failure(db: AsyncSession) -> None:
    result = await _classify(db, text="not json")
    assert (result.success, result.error_codes, result.failure_kind) == (
        False, ["json_parse_error"], ClassifierFailureKind.CHAPTER,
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
