import { RENT_REMINDER_ALTERNATE_EMAIL_LABEL, RENT_REMINDER_CHANNEL_LABEL } from "../constants/rentReminderLabels";
import { RENT_REMINDER_ADDRESS_SLOTS } from "../types/rent/rent-reminder-address-slot";
import type { RentReminderChannel } from "../types/rent/rent-reminder-channel";
import type { RentReminderTarget } from "../types/rent/rent-reminder-target";
import { joinWithAnd } from "./formatList";

/** A channel as a sentence names it: "email" or "text". */
export function rentReminderChannelWord(channel: RentReminderChannel): string {
  return RENT_REMINDER_CHANNEL_LABEL[channel].toLowerCase();
}

/** Channels as a sentence lists them, in the order given: "email and text". */
export function rentReminderChannelWords(channels: readonly RentReminderChannel[]): string {
  return joinWithAnd(channels.map(rentReminderChannelWord));
}

/** One send as history lists it: "Email", "Alternate email" or "Text". */
export function rentReminderSendLabel({ channel, address_slot }: RentReminderTarget): string {
  if (address_slot === RENT_REMINDER_ADDRESS_SLOTS.ALTERNATE) return RENT_REMINDER_ALTERNATE_EMAIL_LABEL;
  return RENT_REMINDER_CHANNEL_LABEL[channel];
}

/** One send as a sentence names it: "email", "alternate email" or "text". */
export function rentReminderSendWord(send: RentReminderTarget): string {
  return rentReminderSendLabel(send).toLowerCase();
}

/** Sends as a sentence lists them, in the order given: "email and alternate email". */
export function rentReminderSendWords(sends: readonly RentReminderTarget[]): string {
  return joinWithAnd(sends.map(rentReminderSendWord));
}
