import { UNLOCK_TAGS } from "../../data/trainers/trainersConfig";
import type { LevelUnlock } from "../../types/trainers/levelUnlock";

/** The words under a spell rank on the level ladder: the demon, how it is learned, who can, and when the level is Classic's. */
export function unlockTags(unlock: LevelUnlock): readonly string[] {
  return [
    unlock.demon,
    unlock.demon && unlock.knownOnSummon ? UNLOCK_TAGS.knownOnSummon : null,
    unlock.grimoire ? UNLOCK_TAGS.grimoire : null,
    unlock.learnedBy === "quest" ? UNLOCK_TAGS.quest : null,
    unlock.learnedBy === "book" ? UNLOCK_TAGS.book : null,
    unlock.races.length ? UNLOCK_TAGS.racesOnly(unlock.races) : null,
    unlock.levelClassic ? UNLOCK_TAGS.classicLevel : null,
  ].filter((tag): tag is string => tag !== null);
}
