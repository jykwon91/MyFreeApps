import type { SmsSignupLinkRequest } from "./sms-signup-link-request";

export interface SmsSignupLinkArgs {
  /** The token from the link's address. */
  token: string;
  body: SmsSignupLinkRequest;
  /** Empty when the page has no captcha (development and CI). */
  turnstileToken: string;
}
