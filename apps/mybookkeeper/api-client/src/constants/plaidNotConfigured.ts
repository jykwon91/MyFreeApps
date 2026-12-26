/** The status the server answers a Plaid request with when the server has no Plaid keys. */
export const PLAID_NOT_CONFIGURED_STATUS = 503;

/** The `detail` of the 503 for Add investments when this server's Plaid account has no investments product. Every other Plaid 503 is the server's setup. Matches the backend's `_INVESTMENTS_UNAVAILABLE`. */
export const PLAID_INVESTMENTS_UNAVAILABLE_DETAIL = "Investment syncing isn't turned on for this server yet";
