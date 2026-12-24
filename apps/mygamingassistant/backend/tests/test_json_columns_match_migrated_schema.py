"""JSON columns are declared JSONB, matching the migrated database.

Migration 0001 created these three columns as JSONB while the models said JSON,
which ``alembic check`` reported as ``modify_type`` drift. CI runs
``alembic upgrade head`` before pytest, so reflecting the schema shows what
production has.
"""
import pytest
from sqlalchemy import create_engine, inspect
from sqlalchemy.dialects.postgresql import JSONB

from app.core.config import settings
from app.models.game.map import Map
from app.models.game.map_zone import MapZone
from app.models.game.source import Source

JSONB_COLUMNS = [
    (Source, "config_json"),
    (Map, "minimap_calibration_json"),
    (MapZone, "polygon_points"),
]


@pytest.mark.parametrize(("model", "column"), JSONB_COLUMNS)
def test_model_declares_jsonb(model: type, column: str) -> None:
    assert isinstance(model.__table__.c[column].type, JSONB)


@pytest.mark.parametrize(("model", "column"), JSONB_COLUMNS)
def test_migrated_database_has_jsonb(model: type, column: str) -> None:
    engine = create_engine(settings.database_url_sync)
    try:
        columns = {c["name"]: c["type"] for c in inspect(engine).get_columns(model.__tablename__)}
    finally:
        engine.dispose()
    assert isinstance(columns[column], JSONB)
