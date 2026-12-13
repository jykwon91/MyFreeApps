import { PERSON_FIELD_PROBLEM_MESSAGES } from "../constants/personFieldProblemMessages";
import {
  PERSON_EMAIL_MAX_LENGTH,
  PERSON_LINKEDIN_MAX_LENGTH,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_TITLE_MAX_LENGTH,
} from "../constants/personFieldLimits";
import type { PersonFormErrors } from "../types/person/person-form-errors";
import type { PersonFormField } from "../types/person/person-form-field";
import type { PersonServerErrors } from "../types/person/person-server-errors";

const MAX_LENGTHS: Partial<Record<PersonFormField, number>> = {
  name: PERSON_NAME_MAX_LENGTH,
  title: PERSON_TITLE_MAX_LENGTH,
  email: PERSON_EMAIL_MAX_LENGTH,
  linkedin_url: PERSON_LINKEDIN_MAX_LENGTH,
  notes: PERSON_NOTES_MAX_LENGTH,
};

/** What to show under one person field: the form's own check first, else what the server said, else nothing. */
export function personFieldMessage(
  errors: PersonFormErrors,
  serverErrors: PersonServerErrors,
  field: PersonFormField,
): string | undefined {
  const problem = errors[field];
  if (problem === undefined) return serverErrors[field];
  const limit = MAX_LENGTHS[field];
  if (problem === "too_long" && limit !== undefined) {
    return `Keep this to ${limit.toLocaleString("en-US")} characters or fewer.`;
  }
  return PERSON_FIELD_PROBLEM_MESSAGES[field]?.[problem];
}
