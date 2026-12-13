import type { FieldErrors, Resolver } from "react-hook-form";
import type { PersonFormField } from "@myjobhunter/api-client/types/person/person-form-field";
import type { PersonFormValues } from "@myjobhunter/api-client/types/person/person-form-values";
import { hasPersonFormErrors } from "@myjobhunter/api-client/utils/hasPersonFormErrors";
import { personFieldMessage } from "@myjobhunter/api-client/utils/personFieldMessage";
import { personFormErrors } from "@myjobhunter/api-client/utils/personFormErrors";

/** Checks the person form with the rules the phone uses too. Pass `saved` when editing. */
export function personFormResolver(saved?: PersonFormValues): Resolver<PersonFormValues> {
  return (values) => {
    const problems = personFormErrors(values, saved);
    if (!hasPersonFormErrors(problems)) return { values, errors: {} };
    const errors: FieldErrors<PersonFormValues> = {};
    for (const field of Object.keys(problems) as PersonFormField[]) {
      errors[field] = { type: problems[field] as string, message: personFieldMessage(problems, {}, field) };
    }
    return { values: {}, errors };
  };
}
