import type { ContactFieldMessages } from "../types/applicant/contact-field-messages";

const CONFLICT = 409;
const UNPROCESSABLE = 422;

/** What to say on the field itself when the server refuses what was typed, or
 *  null when the failure isn't about the value. */
export function contactFieldError(status: number | undefined, messages: ContactFieldMessages): string | null {
  if (status === UNPROCESSABLE) return messages.invalid;
  if (status === CONFLICT) return messages.duplicate ?? null;
  return null;
}
