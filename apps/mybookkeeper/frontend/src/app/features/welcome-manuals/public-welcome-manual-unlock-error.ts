import type { PublicWelcomeManualUnlockError } from "@/app/features/welcome-manuals/PublicWelcomeManualPinForm";

/** HTTP status of a failed unlock request, if it got a response. */
export function unlockFailureStatus(err: unknown): number | undefined {
  return (err as { response?: { status?: number } })?.response?.status;
}

/** What the PIN form tells the guest about a failed unlock it can retry. */
export function unlockErrorKind(status: number | undefined): PublicWelcomeManualUnlockError {
  if (status === 401) return "invalid";
  if (status === 429) return "rate-limited";
  return "unknown";
}
