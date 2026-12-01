import type { SmsSignupRequest } from "./sms-signup-request";

export interface SmsSignupArgs {
  body: SmsSignupRequest;
  /** Empty when the page has no captcha (development and CI). */
  turnstileToken: string;
}
