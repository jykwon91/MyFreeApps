import { HOLDINGS_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/holdingsMessages";
import type { WriteAccess } from "../../types/WriteAccess";

/**
 * What an empty list of holdings says. A hand-kept account invites adding only to someone who may; a viewer, and
 * someone whose role isn't known yet, get words that fit either. An account synced from a bank says it arrives with the sync.
 */
export function emptyHoldingsBody(access: WriteAccess, canAddManually: boolean): string {
  if (!canAddManually) return MSG.noHoldingsSynced;
  return access === "allowed" ? MSG.noHoldingsManual : MSG.noHoldings;
}
