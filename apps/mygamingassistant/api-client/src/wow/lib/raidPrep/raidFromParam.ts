import { DEFAULT_RAID } from "../../data/raidPrep/raidPrepConfig";
import { RAID_PREP_RAIDS } from "../../data/raidPrep/raidPrepRaids";
import type { RaidPrepRaid } from "../../types/raidPrep/raidPrepRaid";

/** The page's `?raid=` value, which names one of the open raids. */
export const RAID_PARAM = "raid";

/** The raid a link asked for among those on offer, or the default one when it names none of them. */
export function raidFromParam(value: string | null, offered: readonly RaidPrepRaid[] = RAID_PREP_RAIDS): RaidPrepRaid {
  return offered.find((r) => r.key === value) ?? offered.find((r) => r.key === DEFAULT_RAID) ?? offered[0];
}
