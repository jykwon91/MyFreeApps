import type { Faction } from "@/games/wow-forever/types/worldMap";

/** An open-world creature whose kill gives a faction's reputation (Classic data). */
export interface EarnKill {
  npcId: number;
  name: string;
  levelMin: number;
  levelMax: number;
  value: number;
  /** Kills stop giving reputation past this standing. */
  maxRank: string;
  /** Who earns it (N = both). */
  side: Faction;
  spot: { zoneId: number; zoneName: string; x: number; y: number };
}
