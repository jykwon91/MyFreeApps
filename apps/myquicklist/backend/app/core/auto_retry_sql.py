"""SQL for "an entry the automatic retry may pick", shared by the sweep's partial index and its migration.

Two kinds: any PENDING entry (owed exactly one call, which settles it, so a task
lost to a restart, a manual retry included, is never stranded whatever its attempt
count), and a FAILED entry under the attempt cap that wasn't answered "unsure". The
cap limits only re-trying failures, so a failing note can't be paid for forever.

The query (``entry_repository._auto_retryable``) adds the time-based in-flight check,
which an index predicate can't hold. Changing a constant used here needs a migration
that rebuilds ``ix_entry_user_auto_retryable``.
"""
from app.core.categorizer_constants import MAX_AUTO_ATTEMPTS
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.category_status import CategoryStatus

def auto_retryable_where_sql() -> str:
    return (
        f"category_status = '{CategoryStatus.PENDING.value}' "
        f"OR (category_status = '{CategoryStatus.FAILED.value}' "
        f"AND category_attempts < {MAX_AUTO_ATTEMPTS} "
        f"AND category_error IS DISTINCT FROM '{CategorizerErrorCode.LOW_CONFIDENCE.value}')"
    )
