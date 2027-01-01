"""The signature of alembic's ``include_object`` hook."""
from __future__ import annotations

from collections.abc import Callable

IncludeObject = Callable[..., bool]
