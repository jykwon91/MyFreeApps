/** Which of a tenant's addresses a reminder went to. A text is always `primary`.
 *  Mirrors ``RentReminderAddressSlot`` in
 *  ``backend/app/core/rent_reminder_address_slot.py``. */
export const RENT_REMINDER_ADDRESS_SLOTS = {
  PRIMARY: "primary",
  ALTERNATE: "alternate",
} as const;

export type RentReminderAddressSlot = (typeof RENT_REMINDER_ADDRESS_SLOTS)[keyof typeof RENT_REMINDER_ADDRESS_SLOTS];
