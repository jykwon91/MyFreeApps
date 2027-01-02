"""Shared Claude extraction primitives.

- ``ExtractionService`` / ``ExtractionResponse`` — the consumer-facing
  text/document extraction API.
- ``create_with_backoff`` / ``stream_with_backoff`` / ``ThrottleState`` / ``throttle`` /
  ``RateLimitEvent`` / ``rate_limit_pause_seconds`` — the lower-level Anthropic-call primitive, reused
  directly by callers that make non-extraction Claude calls (e.g.
  MyBookkeeper's tax advisor) and that need the same shared throttle.
- ``ResearchService`` / ``ResearchResponse`` / ``WebSource`` — the
  web-research API (Claude + server-side web_search / web_fetch),
  returning a JSON payload plus the sources behind it.
- ``find_json`` — pull the JSON payload out of a text response.
- ``THINKING_DISABLED`` — the ``thinking`` setting that turns thinking off.
- ``ExtractionNotConfiguredError`` / ``ExtractionError`` /
  ``ExtractionParseError`` / ``ExtractionTruncatedError`` /
  ``DocumentTooLongError`` /
  ``RateLimitPausedError`` — typed errors.
- ``map_anthropic_error`` / ``map_anthropic_status_error`` /
  ``map_anthropic_connection_error`` / ``AnthropicFailure`` /
  ``AnthropicFailureKind`` — classify a raw SDK failure (and log its
  documented ``error.type``) for callers that call the SDK directly.
- ``extraction_error_from_anthropic`` — the same classification as a typed
  ``ExtractionError`` (what ``ExtractionService`` / ``ResearchService`` raise).
- ``is_transient_failure`` — retry-later vs final for any exception, routed
  on ``ExtractionError.kind`` plus the caller's own transient extras.
"""
from platform_shared.extraction.anthropic_errors import (
    AnthropicFailure,
    AnthropicFailureKind,
    map_anthropic_connection_error,
    map_anthropic_error,
    map_anthropic_status_error,
)
from platform_shared.extraction.backoff import (
    RateLimitEvent,
    ThrottleState,
    create_with_backoff,
    rate_limit_pause_seconds,
    stream_with_backoff,
    throttle,
)
from platform_shared.extraction.errors import (
    DocumentTooLongError,
    ExtractionError,
    ExtractionNotConfiguredError,
    ExtractionParseError,
    ExtractionTruncatedError,
    RateLimitPausedError,
    ResearchRefusedError,
    extraction_error_from_anthropic,
    is_transient_failure,
)
from platform_shared.extraction.json_extract import find_json
from platform_shared.extraction.research import (
    ResearchResponse,
    ResearchService,
    WebSource,
)
from platform_shared.extraction.service import ExtractionResponse, ExtractionService
from platform_shared.extraction.thinking import THINKING_DISABLED

__all__ = [
    "ExtractionService",
    "ExtractionResponse",
    "ResearchService",
    "ResearchResponse",
    "WebSource",
    "find_json",
    "THINKING_DISABLED",
    "create_with_backoff",
    "stream_with_backoff",
    "ThrottleState",
    "throttle",
    "RateLimitEvent",
    "rate_limit_pause_seconds",
    "DocumentTooLongError",
    "ExtractionError",
    "ExtractionNotConfiguredError",
    "ExtractionParseError",
    "ExtractionTruncatedError",
    "RateLimitPausedError",
    "ResearchRefusedError",
    "AnthropicFailure",
    "AnthropicFailureKind",
    "map_anthropic_error",
    "map_anthropic_status_error",
    "map_anthropic_connection_error",
    "extraction_error_from_anthropic",
    "is_transient_failure",
]
