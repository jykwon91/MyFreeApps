import { RAID_LEVEL } from "../../data/raidPrep/raidPrepConfig";

export function levelText(level: number | null): string {
  if (level === null) return `Every open raid needs level ${RAID_LEVEL}: enter yours to tick it off.`;
  return level >= RAID_LEVEL ? `You're level ${RAID_LEVEL}.` : `Reach level ${RAID_LEVEL} first.`;
}
