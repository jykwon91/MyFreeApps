"""Schema that ``alembic revision --autogenerate`` must leave alone (see ``app.db.autogenerate_filter``)."""
from typing import Final

# (table, column) pairs still in the database but no longer mapped.
#   welcome_manuals.unlock_locked_until: the previous image's per-manual PIN
#   lockout, kept by migration wmunlocknet261129 for a revert deploy. Drop it
#   in its own migration, and remove it here, once that release is safely in
#   place.
AUTOGENERATE_IGNORED_COLUMNS: Final[frozenset[tuple[str, str]]] = frozenset({
    ("welcome_manuals", "unlock_locked_until"),
})
