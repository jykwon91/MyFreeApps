// The shape of what POST /errors accepts. These match
// packages/shared-backend/platform_shared/core/client_error_constants.py, and
// tests/test_client_error_constants_parity.py there fails when they don't. The server
// refuses a report over any cap, so the reporter cuts each field down first.
export const CLIENT_ERROR_MESSAGE_MAX_LENGTH = 1000;
export const CLIENT_ERROR_STACK_MAX_LENGTH = 8000;
export const CLIENT_ERROR_SCREEN_MAX_LENGTH = 200;
export const CLIENT_ERROR_APP_VERSION_MAX_LENGTH = 32;
export const CLIENT_ERROR_CODE_MAX_LENGTH = 64;
export const CLIENT_ERROR_TAG_VALUE_MAX_LENGTH = 100;
export const CLIENT_ERROR_CODE_PATTERN = /^[A-Za-z0-9_.:-]+$/;
export const CLIENT_ERROR_APP_VERSION_PATTERN = /^[0-9A-Za-z.+_-]+$/;
export const CLIENT_ERROR_TAG_KEYS = ["provider", "operation", "component", "os_version", "device", "build"] as const;
export const CLIENT_ERROR_PLATFORMS = ["ios", "android", "web"] as const;
export const CLIENT_ERROR_KINDS = ["fatal", "uncaught", "unhandled_rejection", "handled"] as const;

/** Relative to the API base URL, which already ends in /api. */
export const CLIENT_ERRORS_PATH = "/errors";

/** A send that takes longer is dropped. It runs in the background, so nothing waits on it. */
export const CLIENT_ERROR_SEND_TIMEOUT_MS = 10_000;

/** Stands in for an error with no text, since the server needs a message. */
export const CLIENT_ERROR_NO_MESSAGE = "(no message)";

/**
 * A fatal error kills the app before its report can be sent, so it's written to this file first
 * and sent on the next launch. In the cache folder, so error text isn't copied into backups.
 */
export const PENDING_ERROR_REPORTS_FILE = "pending-error-reports.json";
/** At most this many are kept for the next launch; a crash loop keeps the newest. */
export const PENDING_ERROR_REPORTS_MAX = 5;
/** A kept report older than this is dropped rather than sent: the server would delete it soon anyway. */
export const PENDING_ERROR_REPORT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Reports made before the reporter is set up wait for it, up to this many. */
export const EARLY_ERROR_REPORTS_MAX = 10;
/** No more than this many are sent per launch, so an error in a render loop can't flood the server. */
export const ERROR_REPORTS_PER_LAUNCH_MAX = 50;
/** The same error again within this long is the same failure repeating, and isn't sent again. */
export const REPEATED_ERROR_WINDOW_MS = 30_000;
