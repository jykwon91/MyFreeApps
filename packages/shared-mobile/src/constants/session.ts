export const STORED_SESSION_KEY = "platform.session";

/** Who the things this app keeps on the phone belong to. Outlives the session, which the server can end. */
export const LEFTOVERS_OWNER_KEY = "platform.leftoversOwner";

/** Signing out shouldn't sit on a spinner because the network has gone quiet. */
export const LOGOUT_TIMEOUT_MS = 5000;

/** A refresh that never answers would hold up every request waiting for it. */
export const AUTH_REQUEST_TIMEOUT_MS = 15000;

export const TWO_STEP_TIMEOUT_MS = 15_000;

/** An access token is replaced this long before it runs out, so it doesn't run out on the way to the server. */
export const ACCESS_TOKEN_RENEWAL_MARGIN_MS = 30_000;

/** This close to running out, it isn't sent any more, even when it couldn't be replaced. */
export const ACCESS_TOKEN_TRANSIT_MARGIN_MS = 5_000;

/** Reported when the server answers a renewal with neither new tokens nor a refusal. */
export const SESSION_REFRESH_FAILED_ERROR_CODE = "session_refresh_failed";
