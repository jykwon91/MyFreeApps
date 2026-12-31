"""Guards that keep account deletion from silently leaving user data behind.

Deleting an account relies on the database: every foreign key to the user cascades and nothing blocks the
delete. Photos are the one user-owned file: ``account_service.prepare_deletion`` collects every stored key
(``media_repository.keys_for_user``) and removes the files once the deletion commits. These tests fail the
moment a new column looks like a stored file, or a foreign key would block the delete, so the change can't ship
without deciding what deletion does.
"""
import app.models
from app.db.base import Base
from app.models.user.user import User
from platform_shared.testing.account_deletion_assertions import assert_account_deletion_schema
from platform_shared.testing.model_loading import load_all_models

load_all_models(app.models)

USER_TABLE = User.__table__.name

# Columns that look like stored-file references but are not, with the reason.
NOT_STORED_FILE_COLUMNS: dict[str, str] = {
    "daily_usage_counters.bucket": "Name of a quota counter (myfoodlog:user:<id>:<what>), not a file; prepare_deletion removes the user's",
}

# Stored-file columns that ``account_service.prepare_deletion`` collects (media_repository.keys_for_user).
COVERED_BY_CLEANUP: set[str] = {"visit_media.storage_key", "visit_media.thumb_key"}


def test_account_deletion_cannot_leave_data_behind() -> None:
    assert_account_deletion_schema(
        Base.metadata, USER_TABLE, not_stored_files=NOT_STORED_FILE_COLUMNS, covered_by_cleanup=COVERED_BY_CLEANUP,
    )
