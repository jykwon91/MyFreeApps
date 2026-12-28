"""SQL for "an entry the automatic retry may pick", shared by the sweep's partial index and its migration.

Two kinds, both under the attempt cap except one state. A PENDING entry under the
cap, or a queued one never claimed (``category_attempted_at`` null: a manual retry
lost to a restart before it claimed, which spent nothing). And a FAILED entry under
the cap that wasn't answered "unsure". A claimed pending entry past the cap is never
picked again, so a call that keeps dying can't be paid for every two minutes.

The query (``entry_repository._auto_retryable``) adds the time-based in-flight check,
which an index predicate can't hold. Changing a constant used here needs a migration
that rebuilds ``ix_entry_user_auto_retryable``.
"""
from app.core.categorizer_constants import MAX_AUTO_ATTEMPTS
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.category_status import CategoryStatus

def auto_retryable_where_sql() -> str:
    return (
        f"(category_status = '{CategoryStatus.PENDING.value}' "
        f"AND (category_attempted_at IS NULL OR category_attempts < {MAX_AUTO_ATTEMPTS})) "
        f"OR (category_status = '{CategoryStatus.FAILED.value}' "
        f"AND category_attempts < {MAX_AUTO_ATTEMPTS} "
        f"AND category_error IS DISTINCT FROM '{CategorizerErrorCode.LOW_CONFIDENCE.value}')"
    )
