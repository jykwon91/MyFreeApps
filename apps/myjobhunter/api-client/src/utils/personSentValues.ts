import type { PersonFormValues } from "../types/person/person-form-values";
import { extractEmailAddress } from "./extractEmailAddress";
import { normalizeProfileUrl } from "./normalizeProfileUrl";

/**
 * The form's text as `personCreateRequest` and `personFormErrors` measure it: the address taken out of `Name <...>`
 * and `https://` added to a link pasted without one. Counting these, not what was typed, keeps a counter in step
 * with the "too long" check on Save.
 */
export function personSentValues(values: PersonFormValues): PersonFormValues {
  return { ...values, email: extractEmailAddress(values.email), linkedin_url: normalizeProfileUrl(values.linkedin_url) };
}
