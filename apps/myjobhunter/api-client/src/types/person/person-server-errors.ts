import type { PersonFormField } from "./person-form-field";

/** What the server said was wrong with each person field, from a 422's `detail[].loc`. */
export type PersonServerErrors = Partial<Record<PersonFormField, string>>;
