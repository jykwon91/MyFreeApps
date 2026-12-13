import type { RaidSize } from "../../types/raidPrep/raidSize";

/** Rules of thumb from Classic raiding. Blizzard publishes no required composition. */
export const RAID_GROUP_NOTES: Readonly<Record<RaidSize, readonly string[]>> = {
  10: ["About 2 tanks, 2 to 3 healers, the rest damage.", "Two groups of 5: spread the buffs that only reach your group."],
  20: ["About 2 to 3 tanks, 4 to 5 healers, the rest damage.", "Four groups of 5; bring at least one of each buffing class if you can."],
  40: ["About 4 tanks, 10 to 12 healers, the rest damage.", "Eight groups of 5; assign who buffs, decurses and summons before you zone in."],
};
