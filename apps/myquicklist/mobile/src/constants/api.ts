/** Override with EXPO_PUBLIC_API_BASE_URL to run against a local backend. */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://myquicklist.myfreeapps.org/api";

/** The website: the page the captcha loads as, so Turnstile sees the origin its site key allows. */
export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "https://myquicklist.myfreeapps.org";

/**
 * The public Turnstile site key for forgot-password, the one the website's bundle ships
 * (MYQUICKLIST_VITE_TURNSTILE_SITE_KEY). Set EXPO_PUBLIC_TURNSTILE_SITE_KEY to "" against a local backend
 * with no Turnstile secret, which skips the check.
 */
export const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? "0x4AAAAAAHDiV4bUzAvrT7uf";
