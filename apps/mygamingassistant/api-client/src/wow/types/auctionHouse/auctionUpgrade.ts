import type { UpgradeVerdict } from "../itemCompare/upgradeVerdict";

/**
 * The inline upgrade comparison for one Auction House result row, computed against the
 * saved character's equipped gear. The character can't use the item, the slot is empty,
 * or the stats aren't known are shown as short labels; a verdict carries the actual result.
 */
export type AuctionUpgrade =
  | {
      kind: "verdict";
      /** Null when the character's class isn't scored (unknown spec). */
      verdict: UpgradeVerdict | null;
      /** The equipped item in the compared slot: its icon. */
      equippedItemId: number;
      /** The equipped item's name, shown below the verdict. */
      equippedName: string;
      /** "Needs Engineering 225" when the item needs a profession and we don't know the character's. */
      needs: string | null;
    }
  | { kind: "slot-empty"; needs: string | null }
  /** The character's professions don't reach what the item needs to be equipped. */
  | { kind: "needs-skill"; needs: string }
  | { kind: "cant-use" }
  /** The character is below the item's required level. */
  | { kind: "needs-level"; level: number }
  /** The item or its equipped counterpart has random stats not in the game files. */
  | { kind: "unknown-stats" }
  /** Consumables, materials and other non-gear items have no slot to compare. */
  | { kind: "not-equippable" };
