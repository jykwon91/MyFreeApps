"""Which database objects Alembic compares against the models."""
from sqlalchemy.schema import SchemaItem

from app.core.discovery_scheduler_constants import JOBSTORE_TABLE_NAME


def include_object(
    obj: SchemaItem, name: str | None, type_: str, reflected: bool, compare_to: SchemaItem | None,
) -> bool:
    """Skip the APScheduler job store: its library creates and owns that table, so it has no model.

    A reflected index on it is skipped with it.
    """
    if type_ == "table" and name == JOBSTORE_TABLE_NAME:
        return False
    if type_ == "index" and getattr(getattr(obj, "table", None), "name", None) == JOBSTORE_TABLE_NAME:
        return False
    return True
