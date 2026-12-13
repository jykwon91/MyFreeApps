/** `data/gear/gearFacts.json` (Forever client), keyed by item id. */
export interface GearFactsFile {
  clientBuild: string;
  eraLeftovers: readonly number[];
  deprecated: readonly number[];
  /** [profession, skill] */
  crafted: Readonly<Record<string, readonly [string, number]>>;
  /** [skill, rank] */
  requires: Readonly<Record<string, readonly [string, number]>>;
  /** [faction, rank] */
  reputation: Readonly<Record<string, readonly [string, string]>>;
  /** The only side that can use the item (its race mask or its reputation's side). */
  side: Readonly<Record<string, "alliance" | "horde">>;
  pvp: Readonly<Record<string, number>>;
  bindOnPickup: Readonly<Record<string, number>>;
  /** Flat stats an item's Equip spell adds on top of its stat lines, by weight key. */
  equipStats: Readonly<Record<string, Readonly<Record<string, number>>>>;
}
