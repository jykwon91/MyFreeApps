"""Claude could not produce a usable draft; the route answers with HTTP 502."""
from __future__ import annotations

from platform_shared.extraction import AnthropicFailureKind


class OutreachDraftError(RuntimeError):
    """``kind`` is the shared Claude failure kind, or ``None`` for an unusable reply."""

    def __init__(self, kind: AnthropicFailureKind | None = None) -> None:
        super().__init__(kind.name if kind is not None else "unusable reply")
        self.kind = kind
