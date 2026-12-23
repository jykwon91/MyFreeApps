"""What ``discovery_posting_repository.upsert_postings`` did with one fetch's postings."""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class PostingUpsertCounts:
    """``new``: rows inserted. ``updated``: rows refreshed, or brought back for a repost.
    ``twins``: postings already stored under another id or source (not saved again,
    not failures). ``failed``: postings Postgres refused.

    ``twin_holder_external_ids``: the stored rows those twins confirmed are
    still listed, so the expiry sweep counts them as seen.
    """

    new: int = 0
    updated: int = 0
    twins: int = 0
    failed: int = 0
    twin_holder_external_ids: list[str] = field(default_factory=list)
