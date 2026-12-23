"""What saving one fetched posting did (``discovery_posting_repository``)."""
from __future__ import annotations

from typing import Literal

# new: inserted. updated: its row refreshed, or a row brought back for it.
# twin: already stored under another id or source, so not saved again.
PostingWriteOutcome = Literal["new", "updated", "twin"]
