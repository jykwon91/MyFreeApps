import { EMPTY_PERSON_FORM_VALUES } from "../constants/emptyPersonFormValues";
import type { PersonFormField } from "../types/person/person-form-field";
import type { PersonServerErrors } from "../types/person/person-server-errors";

const UNPROCESSABLE = 422;
/** Pydantic's prefix on messages raised from a validator. */
const VALUE_ERROR_PREFIX = /^Value error,\s*/;

function isPersonFormField(value: unknown): value is PersonFormField {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(EMPTY_PERSON_FORM_VALUES, value);
}

/**
 * The fields a 422 from POST or PATCH /people blamed, with the server's message for each:
 * `detail[].loc` like `["body", "email"]`. Empty for any other failure, or a 422 that names no form
 * field, so the caller shows its general message.
 */
export function personServerErrors(error: unknown): PersonServerErrors {
  if (typeof error !== "object" || error === null || !("status" in error) || error.status !== UNPROCESSABLE) return {};
  const data: unknown = "data" in error ? error.data : undefined;
  const detail: unknown = typeof data === "object" && data !== null && "detail" in data ? data.detail : undefined;
  if (!Array.isArray(detail)) return {};
  const errors: PersonServerErrors = {};
  for (const item of detail as unknown[]) {
    if (typeof item !== "object" || item === null || !("loc" in item) || !Array.isArray(item.loc)) continue;
    const [where, field] = item.loc as unknown[];
    if (where !== "body" || !isPersonFormField(field) || errors[field]) continue;
    const msg = "msg" in item && typeof item.msg === "string" ? item.msg.replace(VALUE_ERROR_PREFIX, "") : "";
    if (msg !== "") errors[field] = msg;
  }
  return errors;
}
