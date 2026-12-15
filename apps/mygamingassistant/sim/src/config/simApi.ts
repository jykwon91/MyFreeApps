/** Talking to the website's sim endpoints. */
export const TOKEN_VARIABLE = 'SIM_EXPORT_TOKEN';
/** Hosts the token may be sent to over plain http. */
export const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);
export const REQUEST_TIMEOUT_MS = 60_000;
/** The API's code for a post about gear the member no longer wears. */
export const STALE_SHEET = 'stale_sheet';
/** A refused post's validation errors the log names; the rest are counted. */
export const MAX_REPORTED_PROBLEMS = 5;
/** A field name as the API's schema spells it: anything else in an error's location is never logged. */
export const LOGGED_FIELD = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
/** A validation error's type (`string_too_long`, `duplicate_candidate`). */
export const LOGGED_ERROR_TYPE = /^[a-z_]{1,64}$/;
