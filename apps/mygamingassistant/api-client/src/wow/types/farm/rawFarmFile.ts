import type { SourceCell } from "../../data/spotDecode";
import type { RawFarmRecord } from "./rawFarmRecord";

/** `data/farm/classic/farmDrops.json`, written by `scripts/wow_farm/build.py`. */
export interface RawFarmFile {
  source: string;
  zones: Record<string, string>;
  territory?: Record<string, string>;
  /** Zone id -> "Kalimdor" / "Eastern Kingdoms". */
  continents: Record<string, string>;
  instances?: Record<string, SourceCell[]>;
  items: Record<string, RawFarmRecord>;
}
