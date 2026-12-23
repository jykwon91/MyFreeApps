import { ownershipLabel } from "@mygamingassistant/api-client/wow/lib/owned/ownershipLabel";
import { ownershipLocked } from "@mygamingassistant/api-client/wow/lib/owned/ownershipLocked";
import type { OwnershipStatus } from "@mygamingassistant/api-client/wow/types/owned/ownershipStatus";
import { PRE_BIS_MESSAGES } from "../../../constants/wowPreBis";
import CheckRow from "../checklists/CheckRow";

interface PreBisTickProps {
  /** The item or enchant the tick is for. */
  name: string;
  /** Ticked by the player. */
  isChecked: boolean;
  /** What the worn gear and saved bags say; worn and carried are ticked for you and can't be unticked here. */
  status?: OwnershipStatus;
  onToggle: () => void;
}

/** "I have it": the player's own tick, or what the character's gear says (then ticked and unchangeable). */
export default function PreBisTick({ name, isChecked, status = "unknown", onToggle }: PreBisTickProps) {
  const isLocked = ownershipLocked(status);
  // The words beside the box say what the character's gear says, not whether the player ticked it (the box does that), so they and the name
  // that starts with them stay the same through a tick: a phrase the player just spoke still finds it.
  const label = ownershipLabel(status, false);
  return <CheckRow accessibilityLabel={PRE_BIS_MESSAGES.tickName(label, name)} isChecked={isChecked || isLocked} isDisabled={isLocked} label={label} onToggle={onToggle} />;
}
