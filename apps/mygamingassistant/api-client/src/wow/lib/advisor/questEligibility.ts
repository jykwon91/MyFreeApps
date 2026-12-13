/** Whether the character can take a quest, as far as Blizzard's requirements say. Pure. */
import { REPUTATION_TIER_BASE } from "../../data/advisor/advisorConfig";
import { characterClassId } from "../character/characterClassId";
import { FACTION } from "../../types/worldMap";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { ApiQuest } from "../../types/advisor/apiQuest";

/** The character's raw points with a faction; 0 (Neutral) for one it has never met, null when unknown. */
function reputationPoints({ character }: AdvisorInput, factionId: number): number | null {
  if (!character.reputations) return null;
  const standing = character.reputations.find((r) => r.id === factionId);
  return standing ? (REPUTATION_TIER_BASE[standing.tier] ?? 0) + standing.value : 0;
}

export function meetsRequirements(input: AdvisorInput, quest: ApiQuest): boolean {
  if (quest.faction !== null && FACTION[quest.faction] !== input.settings.faction) return false;
  if (quest.classes.length > 0 && !quest.classes.some((name) => characterClassId(name) === input.settings.classId)) return false;
  if (quest.minLevel !== null && quest.minLevel > input.character.level) return false;
  return quest.reputations.every((need) => {
    const points = reputationPoints(input, need.id);
    // Unknown standing doesn't rule it out; the flag says what it asks.
    if (points === null) return true;
    return (need.min === null || points >= need.min) && (need.max === null || points <= need.max);
  });
}
