/** How many of one item the selected character has, and where. Bags, bank, mail and auctions come from the uploaded Syndicator file. */
export interface ItemOwnership {
  /** Worn right now, as Blizzard's character sheet says. */
  equipped: boolean;
  bags: number;
  bank: number;
  /** Waiting in the mailbox: not collected yet. */
  mail: number;
  /** Listed on the auction house. */
  auctions: number;
}
