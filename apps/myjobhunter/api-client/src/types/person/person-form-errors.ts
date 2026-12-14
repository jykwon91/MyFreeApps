import type { PersonFieldProblem } from "./person-field-problem";
import type { PersonFormField } from "./person-form-field";

/** The person form's problems by field. Empty when it can be sent. */
export type PersonFormErrors = Partial<Record<PersonFormField, PersonFieldProblem>>;
