/** The App Group the Share extension and the app both belong to (the extension arrives in a later release). */
export const SHARED_INBOX_APP_GROUP = "group.org.myfreeapps.myquicklist";

/** Where things sit in the App Group container. The extension writes a note to INBOX_TMP_DIR, then renames it into INBOX_V1_DIR. */
export const SHARED_INBOX_PATHS = {
  /** JSON `{ownerId, account}`: the extension writes under ownerId and reads nothing else. */
  OWNER_FILE: "owner-id",
  INBOX_DIR: "inbox",
  INBOX_V1_DIR: "v1",
  INBOX_TMP_DIR: "tmp",
} as const;

/** Every version of the note file the app understands: a shipped extension keeps writing its own forever. */
export const SHARED_CAPTURE_VERSION = {
  V1: 1,
} as const;

/** A note file is JSON around at most ENTRY_TEXT_MAX_LENGTH characters, each escaped to at most 6 bytes, plus the other fields. */
export const SHARED_CAPTURE_MAX_FILE_BYTES = 80_000;

/** Files looked at in one import, so a flooded drop box can't keep one run busy. */
export const SHARED_INBOX_MAX_FILES_PER_RUN = 200;

/** A file the phone has failed to read for this long is given up on and deleted: no word of it has ever been seen. */
export const SHARED_INBOX_UNREADABLE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;

export const SHARED_CAPTURE_FILE_SUFFIX = ".json";

/** A UUID in its usual 8-4-4-4-12 form. */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An ISO 8601 date and time with a seconds field and a zone, as `Date.toISOString` and Swift's ISO8601DateFormatter write it. */
export const ISO_TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/;

/** What the importer reports about a file it won't import: a code, never a note's words. */
export const SHARED_INBOX_ERROR = {
  UNREADABLE_JSON: "shared_inbox_unreadable_json",
  NOT_AN_OBJECT: "shared_inbox_not_an_object",
  BAD_VERSION: "shared_inbox_bad_version",
  UNKNOWN_VERSION: "shared_inbox_unknown_version",
  BAD_CLIENT_ID: "shared_inbox_bad_client_id",
  BAD_CAPTURED_AT: "shared_inbox_bad_captured_at",
  BAD_OWNER_ID: "shared_inbox_bad_owner_id",
  BAD_TEXT: "shared_inbox_bad_text",
  TOO_LONG: "shared_inbox_too_long",
  FILE_TOO_LARGE: "shared_inbox_file_too_large",
  EMPTY: "shared_inbox_empty",
  WRONG_OWNER: "shared_inbox_wrong_owner",
  DELETE_FAILED: "shared_inbox_delete_failed",
  READ_EXPIRED: "shared_inbox_read_expired",
  READ_FAILED: "shared_inbox_read_failed",
  IMPORT_FAILED: "shared_inbox_import_failed",
  CLEAR_FAILED: "shared_inbox_clear_failed",
} as const;
