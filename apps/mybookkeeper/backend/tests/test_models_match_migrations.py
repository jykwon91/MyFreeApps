"""The models describe the schema the migrations build: ``alembic check`` finds nothing to add.

Reads the Postgres database CI migrates with ``alembic upgrade head`` (``MBK_TEST_POSTGRES_URL``); skipped
locally without it. Compares ``MODEL_METADATA``, the models' own types: ``Base.metadata`` has had its
PostgreSQL types swapped for the SQLite suite by then.

``_KNOWN_DRIFT`` lists a difference that needs a migration of its own, with why. The test also fails when an
entry stops being a difference, so the list can't outlive the migration that fixes it.
"""
from platform_shared.testing.migrated_database import migrated_database_url
from platform_shared.testing.model_migration_difference import ModelMigrationDifference
from platform_shared.testing.models_match_migrations import assert_models_match_migrations
from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy.pool import NullPool

from app.db.autogenerate_filter import include_object
from tests.postgres_metadata import MODEL_METADATA

_TIMESTAMPS_NULLABLE = (
    "the database column is nullable (default now()), the model NOT NULL: needs a migration that sets NOT NULL "
    "once production has no NULL rows"
)
_KNOWN_DRIFT: dict[ModelMigrationDifference, str] = {
    **{
        ("modify_nullable", table, column): _TIMESTAMPS_NULLABLE
        for table in ("activities", "classification_rules", "tax_profiles", "tax_year_profiles")
        for column in ("created_at", "updated_at")
    },
    ("remove_table", "vendor_rules", None): (
        "no model or code reads it since b7095fb113a8 copied its rows into classification_rules; dropping it "
        "needs a migration of its own"
    ),
    ("add_index", "spending_categories", "ix_spending_categories_organization_id"): (
        "the tenant key has only partial (archived_at IS NULL) indexes in the database; the full index the model "
        "declares needs a migration"
    ),
    ("modify_type", "email_queue", "attachment_id"): (
        "the database column is VARCHAR(255) (f3a4b5c6d7e8), the model String(500) for Gmail attachment ids; "
        "widening it needs a migration"
    ),
}


async def test_models_and_migrations_agree() -> None:
    engine = create_async_engine(migrated_database_url("MBK_TEST_POSTGRES_URL"), poolclass=NullPool)
    try:
        await assert_models_match_migrations(
            engine, MODEL_METADATA, known_drift=_KNOWN_DRIFT, include_object=include_object
        )
    finally:
        await engine.dispose()
