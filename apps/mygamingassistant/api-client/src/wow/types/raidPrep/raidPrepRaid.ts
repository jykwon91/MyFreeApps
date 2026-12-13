import type { ProvenanceTag } from "../provenance/provenanceTag";
import type { RaidPrepKey } from "./raidPrepKey";
import type { RaidSize } from "./raidSize";

/** A fact about a raid and how sure we are of it. */
export interface RaidFact {
  text: string;
  proof: ProvenanceTag;
}

export interface RaidPrepRaid {
  key: RaidPrepKey;
  name: string;
  size: RaidSize;
  bosses: number;
  summary: RaidFact;
  entrance: RaidFact;
  entry: RaidFact;
  /** Onyxia: the quest chain for the key item. */
  attunement: boolean;
  resistance: RaidFact;
  /** The resistance stat to gear for, when Blizzard names one. */
  resistStat: "fire_resistance" | null;
}
