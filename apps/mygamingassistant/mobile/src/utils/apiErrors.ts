/** Whether a failed request was the server saying it has no such thing, as opposed to the phone being offline. */
export function isNotFound(error: unknown): boolean {
  return typeof error === "object" && error !== null && "status" in error && error.status === 404;
}
