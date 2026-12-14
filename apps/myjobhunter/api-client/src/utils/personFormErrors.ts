import {
  PERSON_EMAIL_MAX_LENGTH,
  PERSON_LINKEDIN_MAX_LENGTH,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_TITLE_MAX_LENGTH,
} from "../constants/personFieldLimits";
import type { PersonFormErrors } from "../types/person/person-form-errors";
import type { PersonFormValues } from "../types/person/person-form-values";
import { extractEmailAddress } from "./extractEmailAddress";
import { isLinkedInProfileUrl } from "./isLinkedInProfileUrl";
import { isPlainEmailAddress } from "./isPlainEmailAddress";
import { normalizeProfileUrl } from "./normalizeProfileUrl";
import { textLength } from "@platform/core/utils/textLength";

/**
 * What stops the person form from being sent, by field: the backend's rules. When editing, pass
 * what the form started with: an email or link saved before today's rules is not sent back
 * unless changed, so it isn't judged either.
 */
export function personFormErrors(values: PersonFormValues, saved?: PersonFormValues): PersonFormErrors {
  const name = values.name.trim();
  const email = extractEmailAddress(values.email);
  const profile = normalizeProfileUrl(values.linkedin_url);
  const emailChanged = saved === undefined || values.email.trim() !== saved.email.trim();
  const profileChanged = saved === undefined || values.linkedin_url.trim() !== saved.linkedin_url.trim();
  const errors: PersonFormErrors = {};

  if (name === "" && email === "" && profile === "") errors.name = "identity_required";
  else if (textLength(name) > PERSON_NAME_MAX_LENGTH) errors.name = "too_long";

  if (textLength(values.title.trim()) > PERSON_TITLE_MAX_LENGTH) errors.title = "too_long";

  if (emailChanged) {
    if (textLength(email) > PERSON_EMAIL_MAX_LENGTH) errors.email = "too_long";
    else if (email !== "" && !isPlainEmailAddress(email)) errors.email = "invalid";
  }

  if (profileChanged) {
    if (textLength(profile) > PERSON_LINKEDIN_MAX_LENGTH) errors.linkedin_url = "too_long";
    else if (profile !== "" && !isLinkedInProfileUrl(profile)) errors.linkedin_url = "invalid";
  }

  if (textLength(values.notes.trim()) > PERSON_NOTES_MAX_LENGTH) errors.notes = "too_long";
  return errors;
}
