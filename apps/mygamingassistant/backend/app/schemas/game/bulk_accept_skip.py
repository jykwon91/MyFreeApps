from __future__ import annotations

import uuid

from pydantic import BaseModel


class BulkAcceptSkip(BaseModel):
    """One lineup bulk-accept could not accept, with the reason why.

    ``reason`` is operator-facing: it carries the same message the single
    ``POST /lineups/{id}/accept`` endpoint returns as its 422 detail (e.g.
    "Cannot accept lineup: missing required fields: utility_type_id ..."), so
    the operator can fix the lineup instead of staring at a bare "Accepted 0".
    """
    lineup_id: uuid.UUID
    reason: str
