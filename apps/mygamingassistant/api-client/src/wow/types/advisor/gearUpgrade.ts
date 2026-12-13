import type { ClientItem } from "../clientItem";

/** An item that would beat what the character wears, and by how much. */
export interface GearUpgrade {
  item: ClientItem;
  slotLabel: string;
  gain: number;
  preBis: boolean;
}
