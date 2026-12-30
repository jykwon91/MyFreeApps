"""What a span keeps when the scrub of its URLs failed: none of them."""

from __future__ import annotations

from sentry_sdk.types import SpanJSON

from platform_shared.core.sentry_constants import FAILED_SPAN_NAME, UNSAFE_SPAN_ATTRIBUTE_PREFIXES


def withhold_span_urls(span: SpanJSON) -> None:
    """Sentry keeps a span as it was when its hook raises, so the hook drops what holds a URL, or a copy of one, itself."""
    span["name"] = FAILED_SPAN_NAME
    attributes = span.get("attributes", {})
    for name in [name for name in attributes if name.startswith(UNSAFE_SPAN_ATTRIBUTE_PREFIXES)]:
        del attributes[name]
