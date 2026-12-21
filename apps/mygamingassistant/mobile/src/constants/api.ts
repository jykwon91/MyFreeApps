/** Override with EXPO_PUBLIC_API_BASE_URL to run against a local backend. */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://mygamingassistant.myfreeapps.org/api";

/** The website's address: lineup pictures and clips are served from it. */
export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "https://mygamingassistant.myfreeapps.org";

/**
 * The public Turnstile site key the website's bundle ships (MYGAMINGASSISTANT_VITE_TURNSTILE_SITE_KEY), for the human check
 * "Suggest a feature" needs. Set EXPO_PUBLIC_TURNSTILE_SITE_KEY to "" against a local backend with no Turnstile secret,
 * which skips the check.
 */
export const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? "0x4AAAAAADuQQzu8Zm9bXLSe";
