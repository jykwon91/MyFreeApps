// The shape of what POST /errors accepts, for the phone and the website. These match
// packages/shared-backend/platform_shared/core/client_error_constants.py, and
// tests/test_client_error_constants_parity.py there fails when they don't. The server
// refuses a report over any cap, so a reporter cuts each field down first.
export const CLIENT_ERROR_MESSAGE_MAX_LENGTH = 1000;
export const CLIENT_ERROR_STACK_MAX_LENGTH = 4000;
export const CLIENT_ERROR_SCREEN_MAX_LENGTH = 200;
export const CLIENT_ERROR_APP_VERSION_MAX_LENGTH = 32;
export const CLIENT_ERROR_CODE_MAX_LENGTH = 64;
export const CLIENT_ERROR_TAG_VALUE_MAX_LENGTH = 100;
export const CLIENT_ERROR_CODE_PATTERN = /^[A-Za-z0-9_.:-]+$/;
export const CLIENT_ERROR_APP_VERSION_PATTERN = /^[0-9A-Za-z.+_-]+$/;
/** A route pattern ("/invite/:token", "/invite/[token]"), never the address, which can carry a token. */
export const CLIENT_ERROR_SCREEN_PATTERN = /^\/[A-Za-z0-9/_.:*+[\]-]*$/;
export const CLIENT_ERROR_TAG_KEYS = ["provider", "operation", "component", "os_version", "device", "build"] as const;
export const CLIENT_ERROR_PLATFORMS = ["ios", "android", "web"] as const;
export const CLIENT_ERROR_KINDS = ["fatal", "uncaught", "unhandled_rejection", "handled"] as const;

/** Relative to the API base URL, which already ends in /api. */
export const CLIENT_ERRORS_PATH = "/errors";

/** Stands in for an error with no text, since the server needs a message. */
export const CLIENT_ERROR_NO_MESSAGE = "(no message)";

/** The same error again within this long is the same failure repeating, and isn't sent again. */
export const REPEATED_ERROR_WINDOW_MS = 30_000;
/** At most this many recent errors are remembered to spot repeats; the oldest is forgotten first. */
export const REPEATED_ERROR_KEYS_MAX = 100;

/** Describing a thrown object looks at no more than this many of its values, so a huge one can't stall the app. */
export const DESCRIBE_ERROR_MAX_VALUES = 200;
