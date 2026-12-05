import { RENT_REMINDER_CHANNELS } from "../types/rent/rent-reminder-channel";
import type { RentReminderTarget } from "../types/rent/rent-reminder-target";
import { rentReminderSendWord, rentReminderSendWords } from "./rentReminderChannelWords";

/**
 * Where to check whether tries that may have gone out arrived. Only texts can be
 * looked up in Twilio, so an email is checked with the tenant. `sends` has at
 * least one try: with none there's nothing to warn about, and no caller shows a
 * warning then. `who` is how the app names the tenant: "the tenant", their
 * first name, or "them".
 */
export function possiblySentAdvice(sends: readonly RentReminderTarget[], who: string): string {
  const text = sends.some((send) => send.channel === RENT_REMINDER_CHANNELS.SMS);
  const emails = sends.filter((send) => send.channel === RENT_REMINDER_CHANNELS.EMAIL);
  const email = emails.length > 1 ? "emails" : emails.map(rentReminderSendWord).join("");
  if (text && email) {
    return `Check the Twilio console's messaging logs for the text, and ask ${who} about the ${email}, before sending them again.`;
  }
  if (text) return `Check the Twilio console's messaging logs (or ask ${who}) before sending it again.`;
  return `Ask ${who} whether the ${email} arrived before sending ${emails.length > 1 ? "them" : "it"} again.`;
}

/** The warning on a reminder whose last try may already have reached the tenant. */
export function possiblySentWarning(sends: readonly RentReminderTarget[], who: string): string {
  return `The last ${rentReminderSendWords(sends)} may already have reached ${who}. ${possiblySentAdvice(sends, who)}`;
}
