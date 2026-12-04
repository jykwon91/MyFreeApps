/** After a refresh gets no answer, requests that are rejected this soon don't try again. */
export const REFRESH_COOLDOWN_MS = 5000;

/** Answering a 401 from these with a refresh would loop or hide a wrong password. */
export const NO_REFRESH_URL_PARTS = [
  "/auth/jwt/login",
  "/auth/totp/login",
  "/auth/mobile/login",
  "/auth/mobile/refresh",
  "/auth/mobile/logout",
];

/** A request whose account signed out, or was replaced, before it could be sent. */
export const SIGN_IN_CHANGED_MESSAGE = "The sign-in changed before this was sent.";

/** A request whose sign-in couldn't be renewed because the server didn't answer. */
export const SESSION_RENEWAL_UNREACHABLE_MESSAGE = "Couldn't reach the server to renew the sign-in.";

/**
 * Turning 2FA on or off ends every earlier token, the one sent with it too. The response
 * carries the caller's new token in `access_token`.
 */
export const TOKEN_REISSUING_URL_PARTS = ["/auth/totp/verify", "/auth/totp/disable"];
