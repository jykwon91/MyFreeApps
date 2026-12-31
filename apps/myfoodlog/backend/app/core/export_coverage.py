"""Which user-owned tables the data export carries, and why each of the others stays out.

``tests/test_account_export_coverage.py`` fails when a table with a foreign key to ``user`` is in neither
mapping, so a new table can't ship without deciding what the export does with its rows. Add a table to
``EXPORTED_TABLES`` (with the key its rows sit under in ``account_service.build_export``) or to
``NOT_EXPORTED_TABLES`` (with the reason).
"""

# table name -> the top-level key of the export payload that carries its rows.
EXPORTED_TABLES: dict[str, str] = {
    "place": "places",
    "visit": "visits",
    "dish": "dishes",
    "place_merge": "place_merges",
    "visit_media": "visit_media",
}

# table name -> why its rows are not part of the export.
NOT_EXPORTED_TABLES: dict[str, str] = {
    "refresh_sessions": "Sign-in sessions of the owner's phones: credentials, not data the owner entered",
    "deleted_record": "The ids of records the owner deleted, kept so a stale offline create can't bring them back: bookkeeping, no content",
    "review_account": "A marker for the App Review account, set by the operator's CLI: not data the owner entered",
    "client_error_reports": "Crash and error reports the apps sent about themselves: diagnostics, not the owner's data",
}
