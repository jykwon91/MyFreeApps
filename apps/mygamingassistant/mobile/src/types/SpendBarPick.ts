import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";

/** The talent (or node) the bar is about: its words, and what the two buttons can do. */
export interface SpendBarPick {
  icon: WowIcon | null;
  name: string;
  /** "Rank 2 of 5 · 18 points left". */
  rankLine: string;
  /** Why a point can't go in, or null. */
  addReason: string | null;
  /** Why a point can't come out, or null. */
  removeReason: string | null;
  canAdd: boolean;
  canRemove: boolean;
  addLabel: string;
  removeLabel: string;
}
