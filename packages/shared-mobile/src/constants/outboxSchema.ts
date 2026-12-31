/** The outbox table's layout, kept in SQLite's user_version, so a later change knows what it is migrating from. */
export const OUTBOX_SCHEMA_VERSION = 2;

export const OUTBOX_TABLE = "outbox";

/** The table the rows are copied into before it takes the real one's place. */
export const OUTBOX_MIGRATION_TABLE = "outbox_v2";

/** Column list for reads, in the order OutboxRow has them. */
export const OUTBOX_COLUMNS =
  "id, client_id, account_id, kind, payload, file_uri, depends_on, attempts, next_attempt_at, status, captured_at, created_at";

// `status` is a CHECK on the two values the outbox writes; `depends_on` is an `id` of this table, left unenforced so a parent that is gone simply releases its child.
export const outboxTableSql = (table: string): string => `
  CREATE TABLE ${table} (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id TEXT NOT NULL UNIQUE,
    account_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    payload TEXT NOT NULL,
    file_uri TEXT,
    depends_on INTEGER,
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL CHECK (status IN ('queued', 'failed')),
    captured_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`;

export const OUTBOX_INDEXES_SQL = `
  CREATE INDEX IF NOT EXISTS outbox_account_id ON ${OUTBOX_TABLE} (account_id, id);
  CREATE INDEX IF NOT EXISTS outbox_depends_on ON ${OUTBOX_TABLE} (depends_on);
`;
