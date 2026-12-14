import type { OwnershipStatus } from "../../types/owned/ownershipStatus";

/** Worn or carried gear is ticked for the player and stays ticked: the data says they have it. */
export function ownershipLocked(status: OwnershipStatus): boolean {
  return status === "equipped" || status === "carried";
}
