import { NEXT_TALENT_POINTS } from "@/games/wow-forever/data/builds/buildsConfig";
import type { TalentPlanPoint } from "@/games/wow-forever/types/builds/talentPlanPoint";

/**
 * The points to spend next: the one you get at your level and those after it.
 * Below level 10, or with no level, the first ones.
 */
export function nextTalentPoints(points: readonly TalentPlanPoint[], level: number | null): TalentPlanPoint[] {
  const from = level === null ? 0 : points.findIndex((p) => p.level >= level);
  if (from === -1) return [];
  return points.slice(from, from + NEXT_TALENT_POINTS);
}
