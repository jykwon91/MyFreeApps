import type { Faction } from "@/games/wow-forever/types/worldMap";

/** Who sells a reward (Classic data): an open-world spot, or the instance they stand in. */
export interface ReputationVendor {
  npcId: number;
  name: string;
  title: string;
  /** Null for a vendor inside an instance. */
  spot: { zoneId: number; zoneName: string; subzone: string; x: number; y: number } | null;
  /** The instance, for a vendor with no open-world spot; "" otherwise. */
  instance: string;
  faction: Faction;
  /** How many a limited vendor holds at once (0 = unlimited). */
  stock: number;
  restockMinutes: number;
}
