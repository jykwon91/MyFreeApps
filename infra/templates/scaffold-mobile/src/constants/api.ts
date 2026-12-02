/** Override with EXPO_PUBLIC_API_BASE_URL to run against a local backend. */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://__APP_SLUG__.myfreeapps.org/api";

/** The website: the page the captcha loads as, so Turnstile sees the origin its site key allows. */
export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "https://__APP_SLUG__.myfreeapps.org";

/**
 * The public Turnstile site key for sign-up and forgot-password: the one the website's bundle ships. Empty skips the
 * check, which only works against a backend with no Turnstile secret, so set the app's own key as the default
 * here once its backend has one.
 */
export const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? "";
