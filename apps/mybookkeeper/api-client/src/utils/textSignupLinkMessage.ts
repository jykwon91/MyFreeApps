import { SMS_SIGNUP_LINK_TTL_DAYS } from "../constants/textSignupLink";

/** The ready-to-send message the landlord copies, with the tenant's own sign-up link in it. */
export function textSignupLinkMessage(url: string): string {
  return (
    "Hi! I send rent reminders by text through MyBookkeeper. If you'd like them, open this link, " +
    "enter your mobile number and tick the box. It's optional. " +
    `The link works for ${SMS_SIGNUP_LINK_TTL_DAYS} days: ${url}`
  );
}
