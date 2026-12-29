/** The phone's own database file for notes that haven't reached the server. */
export const OUTBOX_DB_NAME = "outbox.db";

/** The outbox table's layout, kept in SQLite's user_version, so a later change knows what it is migrating from. */
export const OUTBOX_SCHEMA_VERSION = 1;
