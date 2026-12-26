"""The one place a classifier's Anthropic request is made.

Async, so a slow answer doesn't block the event loop (the source sync's
heartbeat runs on it), and bounded by ``classifier_call_limits`` so a stalled
call can't outlive the chapter's claim.
"""
from __future__ import annotations

from typing import Any

import anthropic

from app.core.classifier_call_limits import CLASSIFIER_CALL_MAX_RETRIES, CLASSIFIER_CALL_TIMEOUT_SECONDS


async def create_classifier_message(
    *,
    api_key: str,
    model: str,
    max_tokens: int,
    system_prompt: str,
    user_content: list[dict[str, Any]],
) -> anthropic.types.Message:
    """Ask the classifier model once; raises the SDK's ``APIError`` on failure."""
    async with anthropic.AsyncAnthropic(
        api_key=api_key,
        timeout=CLASSIFIER_CALL_TIMEOUT_SECONDS,
        max_retries=CLASSIFIER_CALL_MAX_RETRIES,
    ) as client:
        return await client.messages.create(
            model=model,
            max_tokens=max_tokens,
            system=[
                {
                    "type": "text",
                    "text": system_prompt,
                    "cache_control": {"type": "ephemeral"},
                }
            ],
            messages=[{"role": "user", "content": user_content}],
        )
