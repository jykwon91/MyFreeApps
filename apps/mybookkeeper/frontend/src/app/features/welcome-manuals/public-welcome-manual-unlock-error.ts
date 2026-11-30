import type { PublicWelcomeManualUnlockError } from "@/app/features/welcome-manuals/PublicWelcomeManualPinForm";

/** HTTP status of a failed unlock request, if it got a response. */
export function unlockFailureStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status;
}

/**
 * What the PIN form tells the guest about a failed unlock it can retry. A 422
 * is a code that isn't 1-12 digits: to the guest, just a wrong code.
 */
export function unlockErrorKind(status: number | undefined): PublicWelcomeManualUnlockError {
  if (status === 401 || status === 422) return "invalid";
  if (status === 429) return "rate-limited";
  return "unknown";
}
