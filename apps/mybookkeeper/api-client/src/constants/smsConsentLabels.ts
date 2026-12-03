import type { SmsConsentSource } from "../types/sms/sms-consent-source";

/** How a text sign-up's answer reads in the texting account's list, by where it came from. */
export const SMS_CONSENT_CHOICE_LABELS: Record<SmsConsentSource, { yes: string; no: string }> = {
  web_form: { yes: "Agreed to texts", no: "Did not agree" },
  text_reply: { yes: "Texted START", no: "Texted STOP" },
};

export const SMS_CONSENT_SOURCE_LABELS: Record<SmsConsentSource, string> = {
  web_form: "Sign-up page",
  text_reply: "Text reply",
};

/** A text reply has no name, so the card says how it came in instead. */
export const SMS_CONSENT_TEXT_REPLY_SUBTITLE = "Replied by text to the reminder number";
