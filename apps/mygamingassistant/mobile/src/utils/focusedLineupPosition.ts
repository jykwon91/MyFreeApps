import type { Lineup } from "@mygamingassistant/api-client/types/game";
import type { ListPosition } from "../types/ListPosition";

/** Where a lineup is in the board's sections, or null when it isn't there (it was filtered out, or isn't on this map). */
export function focusedLineupPosition(sections: readonly { data: readonly Lineup[] }[], lineupId: string | null): ListPosition | null {
  if (!lineupId) return null;
  for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
    const itemIndex = sections[sectionIndex].data.findIndex((lineup) => lineup.id === lineupId);
    if (itemIndex >= 0) return { sectionIndex, itemIndex };
  }
  return null;
}
