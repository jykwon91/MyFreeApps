import {
  PERSON_EMAIL_MAX_LENGTH,
  PERSON_LINKEDIN_MAX_LENGTH,
  PERSON_NAME_MAX_LENGTH,
  PERSON_NOTES_MAX_LENGTH,
  PERSON_TITLE_MAX_LENGTH,
} from "@myjobhunter/api-client/constants/personFieldLimits";
import type { PersonFormValues } from "@myjobhunter/api-client/types/person/person-form-values";
import { characterCount } from "@platform/core/utils/characterCount";

/** How much of each capped person field is used, shown from the first keystroke (the website's counters wait for 90%), counted on what is sent (trimmed). */
export function personFieldCounts(values: PersonFormValues): Record<"name" | "title" | "linkedin_url" | "email" | "notes", string> {
  return {
    name: characterCount(values.name.trim(), PERSON_NAME_MAX_LENGTH),
    title: characterCount(values.title.trim(), PERSON_TITLE_MAX_LENGTH),
    linkedin_url: characterCount(values.linkedin_url.trim(), PERSON_LINKEDIN_MAX_LENGTH),
    email: characterCount(values.email.trim(), PERSON_EMAIL_MAX_LENGTH),
    notes: characterCount(values.notes.trim(), PERSON_NOTES_MAX_LENGTH),
  };
}
