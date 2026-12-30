"""What a span keeps when the scrub of its URLs failed: none of them."""

from __future__ import annotations

from sentry_sdk.types import SpanJSON

from platform_shared.core.sentry_constants import (
    FAILED_SPAN_KEPT_ATTRIBUTES,
    FAILED_SPAN_NAME,
    UNSAFE_SPAN_ATTRIBUTE_PREFIXES,
    URL_FILTERED_VALUE,
)


def withhold_span_urls(span: SpanJSON) -> None:
    """Sentry keeps a span as it was when its hook raises, so the hook drops what holds a URL, or a copy of one, itself.

    The request's URL, the name copied from it and its headers go; every other text or list
    attribute the SDK doesn't own (an app's ``feed.url``) is ``[Filtered]``. Numbers and flags stay.
    """
    span["name"] = FAILED_SPAN_NAME
    attributes = span.get("attributes", {})
    for name in [name for name in attributes if name.startswith(UNSAFE_SPAN_ATTRIBUTE_PREFIXES)]:
        del attributes[name]
    for name, value in attributes.items():
        if name in FAILED_SPAN_KEPT_ATTRIBUTES:
            continue
        if isinstance(value, str):
            attributes[name] = URL_FILTERED_VALUE
        elif isinstance(value, (list, tuple)):
            attributes[name] = [URL_FILTERED_VALUE] * len(value)
