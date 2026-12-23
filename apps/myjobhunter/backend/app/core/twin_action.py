"""What to do with a fetched posting, given the stored rows of its posting (``posting_twin_policy``)."""
from __future__ import annotations

from typing import Literal

# No row of its own yet:
#   insert            - a new posting.
#   skip              - the user turned the posting down (dismissed / applied) recently.
#   confirm           - another row lists it: mark that row seen.
#   confirm_take_over - the same, and that row moves to this listing (a company
#                       board's listing of an aggregator copy).
#   revive            - the row holding it expired or closed: it takes this listing.
#   insert_separate   - a new posting under a hash of its own (an old application holds the posting's).
# Its own row exists:
#   refresh              - refresh it, in the posting's cluster.
#   refresh_without_hash - refresh it, but another row holds the posting (it is saved or applied).
#   retire               - expire it: a copy of a posting turned down.
#   retire_confirm       - expire it: a copy of a posting another row lists (mark that one seen).
#   hand_over            - the holder gives this row the posting (and its score and save) and expires.
#   refresh_separate     - refresh it under a hash of its own (an old application holds the posting's).
TwinAction = Literal[
    "insert", "insert_separate", "skip", "confirm", "confirm_take_over", "revive",
    "refresh", "refresh_separate", "refresh_without_hash", "retire", "retire_confirm", "hand_over",
]
