/** The error type platform_shared's `RegistrationEmail` gives a throwaway inbox. */
const DISPOSABLE_EMAIL_ERROR_TYPE = "disposable_email";

/**
 * Whether a failed write was refused because its email field is a temporary-inbox address: a FastAPI 422 list with
 * an item of type `disposable_email` whose `loc` ends in `email`. Reads an RTK Query error (`error.data.detail`).
 */
export function isDisposableEmailRefusal(error: unknown): boolean {
  const detail = (error as { data?: { detail?: unknown } } | null | undefined)?.data?.detail;
  return (
    Array.isArray(detail) &&
    detail.some((item) => {
      const { loc, type } = (item ?? {}) as { loc?: unknown; type?: unknown };
      return type === DISPOSABLE_EMAIL_ERROR_TYPE && Array.isArray(loc) && loc[loc.length - 1] === "email";
    })
  );
}
