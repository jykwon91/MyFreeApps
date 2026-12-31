/** Override with EXPO_PUBLIC_API_BASE_URL to run against a local backend. */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://myfoodlog.myfreeapps.org/api";

/** The website: the page the captcha loads as, so Turnstile sees the origin its site key allows. */
export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "https://myfoodlog.myfreeapps.org";

/**
 * The public Turnstile site key for forgot-password: the website's, the `0x...` value of TURNSTILE_SITE_KEY in the
 * backend's .env.docker. It is MyQuickList's widget until this app has its own: that widget must list this app's
 * hostname, or the captcha won't load here. test_conformance_phone_apps.py requires a real key.
 */
export const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? "0x4AAAAAAHDiV4bUzAvrT7uf";
