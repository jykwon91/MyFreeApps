"""Small numeric helpers."""
from __future__ import annotations

import math
from decimal import Decimal


def finite_or_none(value: Decimal | float | None) -> Decimal | float | None:
    """``value`` unless it is NaN or infinite, which are not amounts."""
    return value if value is not None and math.isfinite(value) else None
