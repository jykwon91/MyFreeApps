"""``thinking`` settings a caller can pass with a Claude request."""
from __future__ import annotations

from typing import TYPE_CHECKING, Final

if TYPE_CHECKING:
    from anthropic.types import ThinkingConfigParam

# Claude Haiku 5.5 thinks when a request says nothing, and thinking counts toward
# ``max_tokens``, so a call with a small cap turns it off. Haiku 5.5 accepts it at
# the default effort; some larger models answer 400, so check before pairing it
# with another model.
THINKING_DISABLED: Final[ThinkingConfigParam] = {"type": "disabled"}
