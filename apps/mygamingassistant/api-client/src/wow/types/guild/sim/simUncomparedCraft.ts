import type { SimSlot } from "./simSlot";

/** Something the guild can make for one of a member's slots that the sim can't run. */
export interface SimUncomparedCraft {
  slot: SimSlot;
  kind: "item" | "enchant";
  /** The item's name; an enchant's recipe name. */
  name: string;
  /** The item's id; null for an enchant. */
  item: number | null;
  crafters: string[];
}
