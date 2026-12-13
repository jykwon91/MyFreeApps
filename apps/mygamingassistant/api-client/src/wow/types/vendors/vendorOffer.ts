import type { StandingAsk } from "./standingAsk";

/** One vendor selling one item, and what you need to buy it there. */
export interface VendorOffer {
  npcId: number;
  stock: number;
  restockMinutes: number;
  /** The standing needed: the Forever files' on the item, else Classic's on the vendor. */
  standing: StandingAsk | null;
  /** Where `standing` comes from. */
  standingFrom: "client" | "classic" | null;
  /** Quests Classic asked you to have finished. */
  quests: string[];
}
