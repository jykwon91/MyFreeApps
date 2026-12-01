// The words a tenant agrees to on the public text sign-up page (/sms-signup).
// The server stores these exact words with each sign-up, from
// backend/app/core/sms_consent_constants.py, and refuses a sign-up sent with
// another version. Change the words in both places and bump the version;
// backend/tests/test_sms_consent_matches_api_client.py fails if they drift.

export const SMS_CONSENT_VERSION = "2026-11-30";

export const SMS_CONSENT_CHECKBOX_LABEL = "I agree to receive SMS messages from MyBookkeeper";

export const SMS_CONSENT_DISCLOSURE = [
  "MyBookkeeper texts rent reminders and related account messages about your tenancy, for your landlord.",
  "Message frequency varies: one reminder before each rent due date, usually 1 to 5 messages a month.",
  "Message and data rates may apply.",
  "Reply STOP to opt out, HELP for help.",
  "Agreeing is optional. You don't have to agree to rent or to send this form.",
] as const;

export const SMS_CONSENT_PRIVACY_PATH = "/privacy";
export const SMS_CONSENT_TERMS_PATH = "/terms#text-messages";

export const SMS_SIGNUP_NAME_MAX_LENGTH = 200;
export const SMS_SIGNUP_PHONE_INPUT_MAX_LENGTH = 32;
