"""One partial index on which a model and its migrated database disagree."""
from __future__ import annotations

from dataclasses import dataclass

from platform_shared.testing.model_migration_difference import ModelMigrationDifference

INDEX_PREDICATE_OPERATION = "modify_index_predicate"


@dataclass(frozen=True)
class IndexPredicateFinding:
    """``model`` is None when the models declare no condition; ``database`` is None for a full index;
    ``rejected`` says Postgres refused the model's condition on the database's table (``model`` is then its text)."""

    table: str
    index: str
    model: str | None
    database: str | None
    rejected: bool = False

    @property
    def key(self) -> ModelMigrationDifference:
        return (INDEX_PREDICATE_OPERATION, self.table, self.index)

    def describe(self) -> str:
        model = "no condition" if self.model is None else repr(self.model)
        if self.rejected:
            model += " (Postgres rejects it on the database's table)"
        database = "no condition (a full index)" if self.database is None else repr(self.database)
        return f"{self.table}.{self.index}: model has {model}, migrated database has {database}"
