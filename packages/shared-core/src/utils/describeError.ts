import { DESCRIBE_ERROR_MAX_VALUES } from "../constants/clientErrors";

/**
 * One line saying what was thrown, for any value: an Error, a string, or anything else. Never throws.
 * An object is written as JSON from no more than DESCRIBE_ERROR_MAX_VALUES of its values.
 */
export function describeError(error: unknown): string {
  if (error instanceof Error) return error.message ? `${error.name}: ${error.message}` : error.name;
  if (typeof error === "string") return error;
  try {
    let values = 0;
    const described = JSON.stringify(error, (_key: string, value: unknown) => {
      values += 1;
      return values > DESCRIBE_ERROR_MAX_VALUES ? undefined : value;
    });
    return described ?? String(error);
  } catch {
    return Object.prototype.toString.call(error);
  }
}
