/** How many of one item the character has, by where it is. */
export interface InventoryEntry {
  bags: number;
  bank: number;
  mail: number;
  /** Listed on the auction house. */
  auctions: number;
  /** Of the bags, bank and mail ones, how many aren't soulbound. */
  unbound: number;
}
