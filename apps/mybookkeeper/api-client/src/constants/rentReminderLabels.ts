import type { RentReminderChannel } from "../types/rent/rent-reminder-channel";
import type { RentReminderSendStatus } from "../types/rent/rent-reminder-send-status";

/** 0 = Monday … 6 = Sunday, matching Python's ``date.weekday()``. */
export const WEEKDAY_NAMES: readonly string[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export const RENT_REMINDER_CHANNEL_LABEL: Record<RentReminderChannel, string> = {
  email: "Email",
  sms: "Text",
};

/** The email channel when it's the one to the tenant's second address. */
export const RENT_REMINDER_ALTERNATE_EMAIL_LABEL = "Alternate email";

/** Shown with the next reminder when the tenant has two addresses. */
export const RENT_REMINDER_BOTH_ADDRESSES_NOTE = "The email goes to both their email and their alternate email.";

/** Who has a text that's been handed off but hasn't been reported on yet
 *  (see `isTextHandedOff`). Each app writes its own sentence around it. */
export const TEXT_HANDOFF_HOLDER = "Twilio";

/** Under the text switch of a plan that still has texts on when its owner may not send them. */
export const SMS_NOT_ALLOWED_NOTE = "Texts can't be sent from your account. Turn this off to keep your email reminders going.";

/** Shown when texts could go out but the tenant hasn't agreed to them. Reads right without the copy button nearby. */
export const TEXT_SIGNUP_NEEDED_NOTE = "No text will go out until this tenant agrees to texts through their sign-up link.";

/** What texts are said to come from when the server doesn't say which number. */
export const SMS_FROM_NUMBER_FALLBACK = "your Twilio number";

export const RENT_REMINDER_STATUS_LABEL: Record<RentReminderSendStatus, string> = {
  queued: "Sending",
  sent_to_provider: "With Twilio",
  sent: "Sent",
  delivered: "Delivered",
  failed: "Failed",
};
