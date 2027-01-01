"""Whether the configured key can use the classifier model, asked of Anthropic before a sync.

``models.retrieve`` is free, so a refused key, missing billing or a retired
model stops a sync before any download, not after the first paid call.
"""
from __future__ import annotations

import anthropic

from app.core.classifier_access_limits import MODEL_CHECK_MAX_RETRIES, MODEL_CHECK_TIMEOUT_SECONDS


async def retrieve_model(api_key: str, model: str) -> None:
    """Raise the SDK's ``APIError`` when the key can't use ``model``."""
    async with anthropic.AsyncAnthropic(
        api_key=api_key, timeout=MODEL_CHECK_TIMEOUT_SECONDS, max_retries=MODEL_CHECK_MAX_RETRIES
    ) as client:
        await client.models.retrieve(model)
