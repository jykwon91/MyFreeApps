import type { TalentPosition } from "@/games/wow-forever/types/talents/talentPosition";
import type { TalentTree } from "@/games/wow-forever/types/talents/talentTree";

/** Where the talent with this name is in a class's trees, or null. */
export function findTalentByName(trees: readonly TalentTree[], name: string): TalentPosition | null {
  for (let tree = 0; tree < trees.length; tree += 1) {
    const talent = trees[tree].talents.findIndex((t) => t.name === name);
    if (talent >= 0) return { tree, talent };
  }
  return null;
}
