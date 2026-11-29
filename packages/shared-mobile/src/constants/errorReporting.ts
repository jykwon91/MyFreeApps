// The phone reporter's own limits. The shape of a report, and the server's caps, are in
// @platform/core's constants/clientErrors.ts, shared with the website.

/** A send that takes longer is dropped. It runs in the background, so nothing waits on it. */
export const ERROR_REPORT_SEND_TIMEOUT_MS = 10_000;

/**
 * A fatal error kills the app before its report can be sent, so it's written to this file first
 * and sent on the next launch. In the cache folder, so error text isn't copied into backups.
 */
export const PENDING_ERROR_REPORTS_FILE = "pending-error-reports.json";
/** At most this many are kept for the next launch; a crash loop keeps the newest. */
export const PENDING_ERROR_REPORTS_MAX = 5;
/** A kept report older than this is dropped rather than sent: the server would delete it soon anyway. */
export const PENDING_ERROR_REPORT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * Kept reports wait this long at launch for the stored session to be read, so the ones sent while signed in
 * are tied to the account. After it, they go signed out.
 */
export const PENDING_ERROR_REPORTS_SESSION_WAIT_MS = 5_000;

/** Reports made before the reporter is set up wait for it, up to this many. */
export const EARLY_ERROR_REPORTS_MAX = 10;
/** No more than this many are sent per launch, so an error in a render loop can't flood the server. */
export const ERROR_REPORTS_PER_LAUNCH_MAX = 50;
