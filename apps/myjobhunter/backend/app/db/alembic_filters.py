"""Which database objects Alembic compares against the models."""
from sqlalchemy.schema import SchemaItem

from app.core.discovery_scheduler_constants import JOBSTORE_TABLE_NAME


def include_object(
    obj: SchemaItem, name: str | None, type_: str, reflected: bool, compare_to: SchemaItem | None,
) -> bool:
    """Skip the APScheduler job store: its library creates and owns that table, so it has no model.

    Skipping the table is enough: Alembic compares a table's indexes only for tables it compares, so
    the store's reflected index needs no rule of its own.
    """
    return not (type_ == "table" and name == JOBSTORE_TABLE_NAME)
