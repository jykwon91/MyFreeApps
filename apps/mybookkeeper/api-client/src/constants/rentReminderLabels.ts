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

/** Who has a text that's been handed off but hasn't been reported on yet
 *  (see `isTextHandedOff`). Each app writes its own sentence around it. */
export const TEXT_HANDOFF_HOLDER = "Twilio";

/** Under the text switch of a plan that still has texts on when its owner may not send them. */
export const SMS_NOT_ALLOWED_NOTE = "Texts can't be sent from your account. Turn this off to keep your email reminders going.";

/** Shown with the sign-up page's address when texts can go out but the tenant's number hasn't agreed to them. */
export const TEXT_SIGNUP_NEEDED_NOTE =
  "This tenant's number hasn't agreed to texts, so no text will go out. Send them this page and ask them to sign up with the number on their record and tick the box:";

/** What texts are said to come from when the server doesn't say which number. */
export const SMS_FROM_NUMBER_FALLBACK = "your Twilio number";

export const RENT_REMINDER_STATUS_LABEL: Record<RentReminderSendStatus, string> = {
  queued: "Sending",
  sent_to_provider: "With Twilio",
  sent: "Sent",
  delivered: "Delivered",
  failed: "Failed",
};
