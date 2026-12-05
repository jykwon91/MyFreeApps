import type { ContactFieldMessages } from "../types/applicant/contact-field-messages";

/** Adding, changing or removing a tenant's second email, on the website and the phone. */
export const APPLICANT_ALTERNATE_EMAIL_MESSAGES = {
  label: "Alternate email",
  add: "Add alternate email",
  change: "Change alternate email",
  save: "Save",
  saving: "Saving...",
  cancel: "Cancel",
  saved: "Alternate email saved",
  removed: "Alternate email removed",
  invalid: "That doesn't look like an email address.",
  failed: "I couldn't save that email. Want to try again?",
  duplicate: "That's already their email. Enter a different address.",
} as const satisfies ContactFieldMessages;
