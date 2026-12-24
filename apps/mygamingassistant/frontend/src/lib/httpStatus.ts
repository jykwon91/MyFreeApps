/** An RTK Query error's HTTP status (`{ status: 404 }`), or null for anything else. */
export function httpStatus(err: unknown): number | null {
  if (typeof err !== "object" || err === null || !("status" in err)) return null;
  return typeof err.status === "number" ? err.status : null;
}

/** 401/403: asking again won't help until the user signs in again or gets access. */
export function isAuthFailure(err: unknown): boolean {
  const status = httpStatus(err);
  return status === 401 || status === 403;
}
