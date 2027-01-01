"""A URL for a route's path pattern: each ``{param}`` filled with a value its converter accepts."""
from __future__ import annotations

import re
import uuid

_PARAMETER = re.compile(r"\{(?P<name>\w+)(?::(?P<converter>\w+))?\}")
_FILLERS = {"uuid": str(uuid.UUID(int=1)), "int": "1", "float": "1.0", "path": "probe/probe"}
_DEFAULT_FILLER = "probe-0000000000000000"


def url_for_pattern(pattern: str) -> str:
    """``/lineups/{lineup_id:uuid}`` -> ``/lineups/00000000-0000-0000-0000-000000000001``."""
    return _PARAMETER.sub(lambda match: _FILLERS.get(match.group("converter") or "", _DEFAULT_FILLER), pattern)
