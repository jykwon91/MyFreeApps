/** Whether a failed request was refused with 429, from RTK Query (`status`) or axios (`response.status`). */
export function isRateLimited(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  if ("status" in error && error.status === 429) return true;
  const response = "response" in error ? error.response : undefined;
  return typeof response === "object" && response !== null && "status" in response && response.status === 429;
}
