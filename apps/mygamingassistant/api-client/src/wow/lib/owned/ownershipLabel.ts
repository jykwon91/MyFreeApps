import { OWNED_COPY } from "../../data/owned/ownedCopy";
import type { OwnershipStatus } from "../../types/owned/ownershipStatus";

/** The words next to a "have it" tick. `ticked` is the player's own tick. */
export function ownershipLabel(status: OwnershipStatus, ticked: boolean): string {
  if (status === "equipped" || status === "carried" || status === "mail") return OWNED_COPY[status];
  if (ticked) return OWNED_COPY.tickedByYou;
  return OWNED_COPY[status];
}
