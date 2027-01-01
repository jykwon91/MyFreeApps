/** Override with EXPO_PUBLIC_API_BASE_URL to run against a local backend. */
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL ?? "https://__APP_SLUG__.myfreeapps.org/api";

/** The website: the page the captcha loads as, so Turnstile sees the origin its site key allows. */
export const WEB_BASE_URL = process.env.EXPO_PUBLIC_WEB_BASE_URL ?? "https://__APP_SLUG__.myfreeapps.org";

/**
 * The public Turnstile site key for sign-up and forgot-password: the website's, the `0x...` value of
 * TURNSTILE_SITE_KEY in the backend's .env.docker. Empty here only until the app has one: its backend refuses
 * sign-up and password reset without a captcha token, so test_conformance_phone_apps.py
 * (TestPhoneCaptchaAppHasItsTurnstileSiteKey) fails until the default below is set.
 */
export const TURNSTILE_SITE_KEY = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? "";
