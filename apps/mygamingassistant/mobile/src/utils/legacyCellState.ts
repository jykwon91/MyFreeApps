import type { LegacyNodeState } from "@mygamingassistant/api-client/wow/types/legacy/legacyNodeState";
import type { TreeCellState } from "../types/TreeCellState";

const CELL_STATES: Readonly<Record<LegacyNodeState, TreeCellState>> = {
  maxed: "maxed",
  "partly spent": "partial",
  open: "open",
  locked: "locked",
  // A placeholder takes no points, and no rank will open it: it reads as closed but without a padlock.
  "coming later": "placeholder",
};

/** How a Legacy node's cell looks: the website's five states on the phone's four. */
export function legacyCellState(state: LegacyNodeState): TreeCellState {
  return CELL_STATES[state];
}
