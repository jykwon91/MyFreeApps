import type { SourceCell } from "../../data/spotDecode";
import type { RawInstanceDrop } from "../itemPages/rawInstanceDrop";

/** One material as `farmDrops.json` stores it; empty parts are left out. */
export interface RawFarmRecord {
  /** `[name, minLevel, maxLevel, chance, zone, subzone, x, y, kind, spawns]`. */
  mobs?: SourceCell[][];
  lower?: number;
  outlier?: boolean;
  others?: SourceCell[][];
  otherCounts?: Record<string, number>;
  unplaced?: number;
  instance?: RawInstanceDrop;
  world?: number[];
}
