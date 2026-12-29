/** The status and Retry-After of a failed request's error, from RTK Query (ApiError) or anything thrown on the way. */
export function apiErrorParts(error: unknown): { status: number | undefined; retryAfter: string | undefined } {
  if (typeof error !== "object" || error === null) return { status: undefined, retryAfter: undefined };
  const status = "status" in error && typeof error.status === "number" ? error.status : undefined;
  const retryAfter = "retryAfter" in error && typeof error.retryAfter === "string" ? error.retryAfter : undefined;
  return { status, retryAfter };
}
