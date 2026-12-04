/** An RTK Query error's HTTP status; undefined when no answer came (offline, a timeout). */
export function statusOf(error: unknown): number | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const status: unknown = (error as { status?: unknown }).status;
  if (typeof status === "number") return status;
  return undefined;
}
