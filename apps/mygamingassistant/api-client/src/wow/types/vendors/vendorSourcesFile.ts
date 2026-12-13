/** `data/vendors/classic/vendorSources.json` (cmangos, GPL-3.0). */
export interface VendorSourcesFile {
  zones: Record<string, string>;
  /** [side, hall name, zone, subzone, x, y] — the doors of the Classic PvP halls. */
  halls: [string, string, number, string, number, number][];
  /** NPC id -> [name, title, side, [[zone, subzone or instance, x, y]]]. */
  npcs: Record<string, [string, string, string, [number | null, string, number | null, number | null][]]>;
  /** Item id -> [npc id, stock, restock minutes, [[faction, standing index]], [quest title]]. */
  items: Record<string, [number, number, number, [string, number][], string[]][]>;
  /** Item id -> [faction, standing index] Classic put on the item and the Forever files don't. */
  classicAsks: Record<string, [string, number]>;
}
