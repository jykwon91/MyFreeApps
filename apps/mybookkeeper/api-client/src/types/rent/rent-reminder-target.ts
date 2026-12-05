import type { RentReminderAddressSlot } from "./rent-reminder-address-slot";
import type { RentReminderChannel } from "./rent-reminder-channel";

/** One place a reminder goes: a channel, and for email which address. */
export interface RentReminderTarget {
  channel: RentReminderChannel;
  address_slot: RentReminderAddressSlot;
}
