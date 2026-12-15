import { LOGGED_ERROR_TYPE, LOGGED_FIELD, MAX_REPORTED_PROBLEMS } from '../../config/simApi';

const fieldPart = (part: unknown): string =>
  Number.isInteger(part) || (typeof part === 'string' && LOGGED_FIELD.test(part)) ? String(part) : '?';

/**
 * Where and what a 422 refused, e.g. `plan.results.12.crafters: too_long`, from the API's `detail`
 * list. Only field names, list positions and error types: an error's message and input can quote
 * what was sent, which names members and their gear. Empty when `detail` isn't such a list.
 */
export function validationProblems(detail: unknown): string[] {
  if (!Array.isArray(detail)) return [];
  const problems = detail.map((error: unknown) => {
    const { loc, type } = (error ?? {}) as { loc?: unknown; type?: unknown };
    const parts = Array.isArray(loc) ? loc.map(fieldPart) : [];
    // An extra field's location ends in the key that was sent, not one the schema names.
    if (type === 'extra_forbidden' && parts.length > 0) parts[parts.length - 1] = '?';
    const where = (parts[0] === 'body' ? parts.slice(1) : parts).join('.') || '?';
    const what = typeof type === 'string' && LOGGED_ERROR_TYPE.test(type) ? type : '?';
    return `${where}: ${what}`;
  });
  const left = problems.length - MAX_REPORTED_PROBLEMS;
  return left > 0 ? [...problems.slice(0, MAX_REPORTED_PROBLEMS), `${left} more`] : problems;
}
