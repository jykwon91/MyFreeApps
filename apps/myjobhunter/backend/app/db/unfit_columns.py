"""Name the values that can't fit their columns.

Postgres's "value too long" and "numeric field overflow" errors don't say
which column, so the log works it out from the model.
"""
from __future__ import annotations

from collections.abc import Mapping

from sqlalchemy import Numeric, String

from app.db.base import Base


def unfit_columns(model: type[Base], values: Mapping[str, object]) -> list[str]:
    """``column (size > limit)`` for each value past its column's declared size."""
    unfit: list[str] = []
    for column in model.__table__.columns:
        value = values.get(column.name)
        kind = column.type
        if isinstance(kind, String) and kind.length and isinstance(value, str):
            if len(value) > kind.length:
                unfit.append(f"{column.name} ({len(value)} > {kind.length} characters)")
        elif isinstance(kind, Numeric) and kind.precision and isinstance(value, (int, float)):
            if abs(value) >= 10 ** (kind.precision - (kind.scale or 0)):
                unfit.append(f"{column.name} ({value:g} overflows NUMERIC({kind.precision}, {kind.scale}))")
    return unfit
