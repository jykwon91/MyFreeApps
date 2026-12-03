import type { TextSignupStatus } from "../types/sms/text-signup-status";

/** How long a tenant's sign-up link works. Mirrors `SMS_SIGNUP_LINK_TTL_DAYS` in the backend. */
export const SMS_SIGNUP_LINK_TTL_DAYS = 30;

/** Mirrors the backend's `SMS_SIGNUP_LINK_INVALID_DETAIL`: one message for an unknown, expired or used link. */
export const SMS_SIGNUP_LINK_INVALID_MESSAGE =
  "This sign-up link has expired or was already used. Ask your landlord for a new one.";

/** The tenant's own text sign-up link on their Rent reminders card, on the website and the phone. */
export const TEXT_SIGNUP_LINK_MESSAGES = {
  heading: "Text sign-up",
  copy: "Copy sign-up link",
  copying: "Copying...",
  copied: "Sign-up message copied. Paste it into a text or email to your tenant.",
  failed: "I couldn't make a sign-up link. Want to try again?",
  clipboardFailed: "I couldn't copy it. Select the message below and copy it yourself.",
  hint: "Send your tenant their own sign-up link. They enter their mobile number and choose whether to get texts; their answer shows here.",
} as const;

export const TEXT_SIGNUP_STATUS_LABELS: Record<TextSignupStatus, string> = {
  signed_up: "Signed up",
  declined: "Declined",
  not_yet: "Not yet",
};
