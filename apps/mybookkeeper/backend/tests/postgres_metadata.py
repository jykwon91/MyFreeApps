"""A copy of ``Base.metadata`` as the models declare it, for tests that compare it with Postgres.

``conftest`` swaps the PostgreSQL-only column types on ``Base.metadata`` for SQLite at import time,
so after that ``Base.metadata`` no longer says what the migrations built. ``conftest`` imports this
module before the swap; the copy keeps the original types, because the swap assigns each column a
new type instead of changing the shared one.
"""
from sqlalchemy import MetaData

import app.models  # noqa: F401 — registers every table before the copy
from app.db.base import Base

MODEL_METADATA = MetaData(naming_convention=Base.metadata.naming_convention)
for _table in Base.metadata.sorted_tables:
    _table.to_metadata(MODEL_METADATA)
