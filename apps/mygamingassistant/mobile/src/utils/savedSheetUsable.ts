import { statusOf } from "@mygamingassistant/api-client/wow/lib/queryErrorStatus";

/** Whether a failed lookup is the server being out of reach (no answer, or a 5xx), not Blizzard saying no to the name. */
export function savedSheetUsable(error: unknown): boolean {
  if (!error) return false;
  const status = statusOf(error);
  return status === undefined || status >= 500;
}
