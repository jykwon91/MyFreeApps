/**
 * Where a text sign-up record came from. Mirrors the backend's `SmsConsentSource`
 * (app/core/sms_consent_source.py).
 *
 * - `web_form`: the public sign-up page, a yes or a no.
 * - `text_reply`: a STOP (a no) or START (a yes) texted to the reminder number.
 */
export type SmsConsentSource = "web_form" | "text_reply";
