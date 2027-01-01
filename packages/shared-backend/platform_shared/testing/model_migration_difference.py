"""The key a models-versus-migrations report uses for one operation of alembic's ``compare_metadata``."""
from __future__ import annotations

ModelMigrationDifference = tuple[str, str | None, str | None]  # (operation, table, column / index / constraint)


def difference_key(operation: tuple) -> ModelMigrationDifference:
    """``(operation, table, name)``: a column's name, or an index's or constraint's (its columns when unnamed).

    Column operations (``add_column``, ``remove_column``) and ``modify_*`` carry ``(schema, table, column)`` after
    the kind, not an object with a name, so ``operation[1]`` is the schema there and says nothing about the change.
    """
    kind = operation[0]
    if kind.endswith("_column") or kind.startswith("modify_"):
        column = operation[3]
        return (kind, operation[2], getattr(column, "name", column))
    item = operation[1]
    table = getattr(item, "table", item)
    name = getattr(item, "name", None)
    if kind.endswith(("_index", "_constraint", "_fk")) and name is None:
        name = "(" + ", ".join(column.name for column in item.columns) + ")"
    return (kind, getattr(table, "name", None), name if table is not item else None)
