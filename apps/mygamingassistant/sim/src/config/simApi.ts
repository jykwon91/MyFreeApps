/** Talking to the website's sim endpoints. */
export const TOKEN_VARIABLE = 'SIM_EXPORT_TOKEN';
/** Hosts the token may be sent to over plain http. */
export const LOCAL_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]']);
export const REQUEST_TIMEOUT_MS = 60_000;
/** The API's code for a post about gear the member no longer wears. */
export const STALE_SHEET = 'stale_sheet';
