import { TURNSTILE_COPY } from "../constants/turnstile";

/** What a screen reader says as a folding check closes ("Check done") and as it opens again; nothing otherwise. */
export function turnstileAnnouncement(collapseWhenDone: boolean, folded: boolean, lapsed: boolean): string | undefined {
  if (!collapseWhenDone) return undefined;
  if (folded) return TURNSTILE_COPY.done;
  return lapsed ? TURNSTILE_COPY.reopened : undefined;
}
