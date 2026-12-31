export interface OutboxStoreOptions {
  /** The database file's name, in the app's own storage. */
  name: string;
  /**
   * Set by an app whose phone already holds version 1 databases (rows with one `text` column): the kind its
   * migrated rows get, each with `{ "text": ... }` as payload. Without it, a version 1 database fails to open
   * rather than lose its rows.
   */
  legacyTextKind?: string;
}
