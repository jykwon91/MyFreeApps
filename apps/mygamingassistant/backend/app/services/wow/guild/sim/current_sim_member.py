"""A level-60 member whose sheet can be simulated now."""
from __future__ import annotations

import uuid
from typing import NamedTuple


class CurrentSimMember(NamedTuple):
    character_id: uuid.UUID
    # The hash of the sim inputs their stored sheet holds now.
    sheet_hash: str
