import { FACTION_NAME } from "../../data/factionNames";
import { FACTION } from "../../types/worldMap";
import type { QuestIndexEntry } from "../../types/quests/questIndexEntry";
import { questLevelText } from "../dungeons/describeQuest";

/** "Level 12 · from level 9 · Alliance · Elwynn Forest": a quest's line in the list. Neutral and a missing zone are left out. */
export function questRowMeta(quest: Pick<QuestIndexEntry, "level" | "minLevel" | "side">, zoneName: string | null): string {
  const faction = quest.side === FACTION.neutral ? null : FACTION_NAME[quest.side];
  return [questLevelText(quest), faction, zoneName].filter(Boolean).join(" · ");
}
