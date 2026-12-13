import type { PersonCreateRequest } from "../types/person/person-create-request";
import type { PersonFormValues } from "../types/person/person-form-values";
import { extractEmailAddress } from "./extractEmailAddress";
import { normalizeProfileUrl } from "./normalizeProfileUrl";

/**
 * The add-person form as POST /people takes it: trimmed, the address taken out of `Name <…>`,
 * `https://` added to a link pasted without one, and blank fields left out.
 */
export function personCreateRequest(
  values: PersonFormValues,
  companyId: string,
  applicationId?: string,
): PersonCreateRequest {
  const request: PersonCreateRequest = { company_id: companyId };
  if (applicationId !== undefined) request.application_id = applicationId;
  const name = values.name.trim();
  const title = values.title.trim();
  const email = extractEmailAddress(values.email);
  const profile = normalizeProfileUrl(values.linkedin_url);
  const notes = values.notes.trim();
  if (name !== "") request.name = name;
  if (title !== "") request.title = title;
  if (email !== "") request.email = email;
  if (profile !== "") request.linkedin_url = profile;
  if (values.role !== "") request.role = values.role;
  if (notes !== "") request.notes = notes;
  return request;
}
