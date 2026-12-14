import { useId } from "react";
import { OWNED_COPY } from "@mygamingassistant/api-client/wow/data/owned/ownedCopy";
import { ownershipLabel } from "@mygamingassistant/api-client/wow/lib/owned/ownershipLabel";
import { ownershipLocked } from "@mygamingassistant/api-client/wow/lib/owned/ownershipLocked";
import type { OwnershipStatus } from "@mygamingassistant/api-client/wow/types/owned/ownershipStatus";

interface PreBisTickProps {
  label: string;
  /** Ticked by the player. */
  checked: boolean;
  /** What the character's worn gear and saved bags say; worn and carried are ticked for you and can't be unticked here. */
  status?: OwnershipStatus;
  onToggle: () => void;
}

/** "I have it", at a phone-sized tap target. */
export default function PreBisTick({ label, checked, status = "unknown", onToggle }: PreBisTickProps) {
  const textId = useId();
  const locked = ownershipLocked(status);
  return (
    <label className="inline-flex min-h-11 items-center gap-2 text-sm" data-ownership={status}>
      <input
        type="checkbox"
        className="h-5 w-5"
        aria-label={OWNED_COPY.haveLabel(label)}
        aria-describedby={textId}
        aria-disabled={locked || undefined}
        checked={checked || locked}
        onChange={() => {
          if (!locked) onToggle();
        }}
      />
      <span id={textId}>{ownershipLabel(status, checked)}</span>
    </label>
  );
}
