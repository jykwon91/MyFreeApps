"""The migration flags unfiled returns whose deactivated rental lost its depreciation.

The MBK suite has no Postgres fixture here, so the ``UPDATE`` runs on SQLite; CI's
``alembic upgrade head`` runs it on Postgres.
"""
from __future__ import annotations

import datetime as _dt
import importlib.util
import uuid
from decimal import Decimal
from pathlib import Path

import sqlalchemy as sa

from app.db.base import Base
from app.models.properties.property import PropertyType
from app.models.properties.property_classification import PropertyClassification

_MIGRATION = (
    Path(__file__).resolve().parents[1]
    / "alembic" / "versions" / "propdeact270101_flag_returns_with_deactivated_rentals.py"
)
_TABLES = ("organizations", "properties", "tax_returns")


def _flag_statement() -> str:
    spec = importlib.util.spec_from_file_location("propdeact", _MIGRATION)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module._FLAG_RETURNS


def test_flags_only_unfiled_returns_with_a_deactivated_depreciable_rental() -> None:
    engine = sa.create_engine("sqlite://")
    meta = Base.metadata.tables
    Base.metadata.create_all(engine, tables=[meta[name] for name in _TABLES])
    user = uuid.uuid4()
    deactivated, active, no_price = (uuid.uuid4() for _ in range(3))
    properties = (
        (deactivated, False, Decimal("200000")),
        (active, True, Decimal("200000")),
        (no_price, False, None),
    )
    returns = {
        "flagged": (deactivated, 2025, "draft"),
        "filed": (deactivated, 2024, "filed"),
        "active": (active, 2025, "draft"),
        "no_price": (no_price, 2025, "draft"),
    }
    ids = {name: uuid.uuid4() for name in returns}

    with engine.begin() as conn:
        for org_id, is_active, price in properties:
            conn.execute(meta["organizations"].insert().values(id=org_id, name="Org", created_by=user))
            conn.execute(meta["properties"].insert().values(
                id=uuid.uuid4(), organization_id=org_id, user_id=user, name="H", is_active=is_active,
                classification=PropertyClassification.INVESTMENT, type=PropertyType.LONG_TERM,
                purchase_price=price, date_placed_in_service=_dt.date(2020, 1, 1),
            ))
        for name, (org_id, year, status) in returns.items():
            conn.execute(meta["tax_returns"].insert().values(
                id=ids[name], organization_id=org_id, tax_year=year, status=status, needs_recompute=False,
            ))
        conn.execute(sa.text(_flag_statement()))
        rows = conn.execute(sa.select(meta["tax_returns"].c.id, meta["tax_returns"].c.needs_recompute))
        flagged = {row.id for row in rows if row.needs_recompute}

    assert flagged == {ids["flagged"]}
