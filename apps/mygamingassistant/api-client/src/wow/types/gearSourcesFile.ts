/** `data/gear/classic/gearSources.json` (cmangos Classic), keyed by item id / dungeon map id. */
export interface GearSourcesFile {
  /** [name, Forever level, level to enter] */
  dungeons: Readonly<Record<string, readonly [string, number, number]>>;
  raidOnly: readonly number[];
  /** Gear Classic gated behind a PvP rank or a battleground reputation. */
  pvp: readonly number[];
  /** Gear only one side's vendors sell, with no other source. */
  vendorSide: Readonly<Record<string, string>>;
  /** [title, min level, quest level, side, classes, and `false` when the Forever client doesn't list the quest] */
  quests: Readonly<Record<string, readonly (readonly [string, number, number, string, string, false?])[]>>;
  /** [boss, dungeon map id] */
  drops: Readonly<Record<string, readonly (readonly [string, number])[]>>;
}
