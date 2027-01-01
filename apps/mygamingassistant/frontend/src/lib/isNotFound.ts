/** An RTK Query error (`{ status: 404 }`) or a rejected `queryFulfilled` (`{ error: { status: 404 } }`). */
export function isNotFound(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  if ("status" in err && err.status === 404) return true;
  return "error" in err && isNotFound(err.error);
}
