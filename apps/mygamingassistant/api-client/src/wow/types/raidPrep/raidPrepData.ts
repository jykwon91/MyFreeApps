import type { ConsumableRow } from "./consumableRow";
import type { RaidPrepAttunementStep } from "./raidPrepAttunementStep";
import type { RaidPrepItem } from "./raidPrepItem";
import type { RaidPrepKey } from "./raidPrepKey";
import type { PlayerFaction } from "../worldMap";

/** `data/raidPrep/raidPrep.json`, written by `backend/scripts/wow_raid_prep/build.py`. */
export interface RaidPrepData {
  generatedAt: string;
  clientBuild: string;
  apiBuild: string;
  attunement: Record<PlayerFaction, readonly RaidPrepAttunementStep[]>;
  hyjalBosses: readonly string[];
  /** Raid maps in the client files that aren't one of the open raids. */
  otherRaidMaps: readonly string[];
  items: Readonly<Record<string, RaidPrepItem>>;
  /** Raid -> class -> role -> rows, in the order to show them. */
  consumables: Readonly<Record<RaidPrepKey, Record<string, Record<string, readonly ConsumableRow[]>>>>;
}
