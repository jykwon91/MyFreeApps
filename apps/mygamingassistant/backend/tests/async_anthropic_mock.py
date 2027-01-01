"""A stand-in for the SDK's ``AsyncAnthropic`` client, for tests of the classifiers.

Patch ``classifier_call.anthropic.AsyncAnthropic`` and give the class mock this
as its ``return_value``: ``messages.create`` is awaitable and ``async with``
yields the client itself.
"""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

CLASSIFIER_CALL_PATCH = "app.services.classification.classifier_call.anthropic.AsyncAnthropic"


def async_anthropic_client() -> MagicMock:
    client = MagicMock()
    client.messages.create = AsyncMock()
    client.__aenter__ = AsyncMock(return_value=client)
    client.__aexit__ = AsyncMock(return_value=None)
    return client
