"""Each CHECK the models declare is in the migrated database with the same condition.

Alembic's autogenerate comparison ignores what a CHECK says, so a value added to a model's list with no
migration (or the reverse) passes every other test. Reads the database CI migrates with alembic upgrade head.
"""
from platform_shared.testing.check_constraint_drift import assert_checks_match_database
from platform_shared.testing.migrated_database import migrated_database_url
from platform_shared.testing.model_loading import load_all_models

import app.models
from app.db.base import Base


def test_model_checks_match_the_migrated_database() -> None:
    load_all_models(app.models)
    assert_checks_match_database(Base.metadata, migrated_database_url("MBK_TEST_POSTGRES_URL"))
