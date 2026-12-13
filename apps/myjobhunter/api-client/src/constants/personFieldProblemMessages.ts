import type { PersonFieldProblem } from "../types/person/person-field-problem";
import type { PersonFormField } from "../types/person/person-form-field";

const LINKEDIN_PROBLEM = "Enter a LinkedIn profile link, like linkedin.com/in/name";

/** Problems worded per field; `too_long` is worded from the field's limit. */
export const PERSON_FIELD_PROBLEM_MESSAGES: Partial<Record<PersonFormField, Partial<Record<PersonFieldProblem, string>>>> = {
  name: { identity_required: "Add a name, an email or a LinkedIn profile" },
  email: { invalid: "Enter one email address, like sam@acme.com" },
  linkedin_url: { invalid: LINKEDIN_PROBLEM },
};
