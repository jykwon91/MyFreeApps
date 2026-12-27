from __future__ import annotations

from pydantic import BaseModel

from app.schemas.game.bulk_accept_skip import BulkAcceptSkip
from app.schemas.game.lineup_read import LineupRead


class BulkAcceptResult(BaseModel):
    """Outcome of POST /lineups/bulk-accept.

    ``accepted`` carries the lineups that transitioned to 'accepted'.
    ``skipped`` carries the ones that could not be accepted, each with a
    human-readable reason. Skips never abort the batch — a missing-field
    lineup in the selection does not block the valid ones from accepting.
    """
    accepted: list[LineupRead]
    skipped: list[BulkAcceptSkip]
