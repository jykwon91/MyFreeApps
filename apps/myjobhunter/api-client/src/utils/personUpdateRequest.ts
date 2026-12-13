import type { PersonFormValues } from "../types/person/person-form-values";
import type { PersonUpdateRequest } from "../types/person/person-update-request";
import { extractEmailAddress } from "./extractEmailAddress";
import { normalizeProfileUrl } from "./normalizeProfileUrl";

/** The fields the edit form changed, as PATCH /people/{id} takes them; a cleared one is `null`. */
export function personUpdateRequest(values: PersonFormValues, saved: PersonFormValues): PersonUpdateRequest {
  const changed = (field: keyof PersonFormValues) => values[field].trim() !== saved[field].trim();
  const request: PersonUpdateRequest = {};
  if (changed("name")) request.name = values.name.trim() || null;
  if (changed("title")) request.title = values.title.trim() || null;
  if (changed("email")) request.email = extractEmailAddress(values.email) || null;
  if (changed("linkedin_url")) request.linkedin_url = normalizeProfileUrl(values.linkedin_url) || null;
  if (changed("role")) request.role = values.role || null;
  if (changed("notes")) request.notes = values.notes.trim() || null;
  return request;
}
