import { UNREADABLE_LEASE_DATE_CODE } from "../constants/leaseDocumentsLocked";
import { errorDetail } from "./errorDetail";
import { httpStatus } from "./httpStatus";

/**
 * The placeholder keys holding a move-in or move-out date the server couldn't read, or null when the failure is
 * something else. Told apart from the 422 for a missing required value by its code, never by the wording.
 */
export function unreadableLeaseDateKeys(error: unknown): string[] | null {
  if (httpStatus(error) !== 422) return null;
  const detail = errorDetail(error) as { code?: unknown; keys?: unknown } | undefined;
  if (detail?.code !== UNREADABLE_LEASE_DATE_CODE) return null;
  return Array.isArray(detail.keys) ? detail.keys.filter((key): key is string => typeof key === "string") : [];
}
