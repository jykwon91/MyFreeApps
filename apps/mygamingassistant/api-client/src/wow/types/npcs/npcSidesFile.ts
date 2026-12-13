/** `data/quests/classic/npcSides.json`, written by `scripts/wow_npc_sides` (cmangos Classic data). */
export interface NpcSidesFile {
  /** Ids by the side they serve; "N" shuts neither side out. */
  npc: Record<string, number[]>;
  object: Record<string, number[]>;
  /** Quest id -> `[name, side]` per side, for the quests whose first listed giver doesn't serve every side. */
  stepGivers: Record<string, string[][]>;
}
