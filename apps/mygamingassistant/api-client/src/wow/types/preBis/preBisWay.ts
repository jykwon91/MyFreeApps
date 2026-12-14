import type { CraftedBy } from "../itemPages/craftedBy";
import type { InstanceInfo } from "../itemPages/instanceInfo";
import type { ProvenanceTag } from "../provenance/provenanceTag";

/** A place on a zone map. */
export interface PreBisSpot {
  zoneId: number;
  zoneName: string;
  subzone: string;
  x: number;
  y: number;
}

/** One way to get an item. `spot` / `instance` null = not placed in the data. */
export type PreBisWay =
  | { kind: "boss"; mob: string; chance: number; instance: InstanceInfo; raid: boolean }
  | { kind: "quest"; questId: number; title: string; level: number; minLevel: number; hasPage: boolean; reward: ProvenanceTag; raid: boolean }
  | { kind: "crafted"; craft: CraftedBy }
  | { kind: "vendor"; vendor: string; spot: PreBisSpot }
  | { kind: "reputation"; faction: string; rank: string; price: number | null; vendors: readonly { name: string; spot: PreBisSpot | null }[] }
  | { kind: "drop"; mob: string | null; chance: number | null; levels: [number, number]; spot: PreBisSpot | null; zones: readonly string[]; raid: boolean }
  | { kind: "container"; names: readonly string[] };
