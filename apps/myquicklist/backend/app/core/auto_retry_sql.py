"""SQL for "an entry the automatic retry may pick", shared by the sweep's partial index and its migration.

The query (``entry_repository._auto_retryable``) adds the time-based in-flight check,
which an index predicate can't hold. Changing a constant used here needs a migration
that rebuilds ``ix_entry_user_auto_retryable``.
"""
from app.core.categorizer_constants import MAX_AUTO_ATTEMPTS
from app.core.categorizer_error_code import CategorizerErrorCode
from app.core.category_status import CategoryStatus

AUTO_RETRY_STATUSES: tuple[CategoryStatus, ...] = (CategoryStatus.PENDING, CategoryStatus.FAILED)


def auto_retryable_where_sql() -> str:
    statuses = ", ".join(f"'{status.value}'" for status in AUTO_RETRY_STATUSES)
    return (
        f"category_status IN ({statuses}) "
        f"AND category_attempts < {MAX_AUTO_ATTEMPTS} "
        f"AND category_error IS DISTINCT FROM '{CategorizerErrorCode.LOW_CONFIDENCE.value}'"
    )
