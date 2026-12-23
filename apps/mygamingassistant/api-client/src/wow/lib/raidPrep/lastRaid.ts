import { RAID_PREP_LAST_RAID_STORAGE_KEY } from "../../data/raidPrep/raidPrepConfig";
import { RAID_PREP_RAIDS } from "../../data/raidPrep/raidPrepRaids";
import { readStored, writeStored } from "../platform/deviceStorage";
import type { RaidPrepKey } from "../../types/raidPrep/raidPrepKey";

const parseRaid = (raw: unknown): RaidPrepKey | null => RAID_PREP_RAIDS.find((r) => r.key === raw)?.key ?? null;

/** The raid picked last time, or null when none was or storage holds something else. */
export const readLastRaid = (): RaidPrepKey | null => readStored(RAID_PREP_LAST_RAID_STORAGE_KEY, parseRaid, null);

export const writeLastRaid = (raid: RaidPrepKey): void => writeStored(RAID_PREP_LAST_RAID_STORAGE_KEY, raid);
