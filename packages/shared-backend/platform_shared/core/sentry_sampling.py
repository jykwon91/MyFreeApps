"""Which traces Sentry keeps (``sentry_sdk.init(traces_sampler=...)``)."""

from __future__ import annotations

from sentry_sdk.types import SamplingContext

from platform_shared.core.sentry_constants import TRACE_ROOT_OPS, TRACE_ROOT_SAMPLE_RATE


def sample_trace(sampling_context: SamplingContext) -> float:
    """Follow the parent's decision; with no parent, keep only requests and websockets.

    sentry-sdk 3 makes a span with no parent the root of a new trace, so every
    database query, HTTP call or Claude call a worker or scheduler makes outside
    a request would be a trace of its own and spend the quota. 2.x sent none.
    """
    parent_sampled = sampling_context.get("parent_sampled")
    if parent_sampled is not None:
        return 1.0 if parent_sampled else 0.0
    op = sampling_context["transaction_context"].get("op")
    return TRACE_ROOT_SAMPLE_RATE if op in TRACE_ROOT_OPS else 0.0
