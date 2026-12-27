import { npcFor } from "../lib/npcs/npcSides";
import type { SourceLookup } from "../data/sourceDecode";
import { placeLabel } from "../food/recipeSources";
import type { CraftReagent, CraftSpecRecord } from "../types/crafting";
import type { SpecQuest } from "../types/craftSpecs/specQuest";
import type { PlayerFaction } from "../types/worldMap";

/** The Classic quests that teach a specialization which your faction can take. */
export function specQuestsFor(record: CraftSpecRecord | undefined, sources: SourceLookup, faction: PlayerFaction): SpecQuest[] {
  return (record?.quests ?? []).flatMap((q) => {
    const quest = sources.quest(q.id);
    return quest && (quest.side === "N" || quest.side === faction) ? [{ ...q, quest }] : [];
  });
}

/** "Classic quest “Title” (skill 150, level 40) from Giver, Place." */
export function specQuestText(q: SpecQuest, faction: PlayerFaction): string {
  const giver = npcFor(q.quest.givers, faction);
  const from = giver ? ` from ${giver.name}, ${placeLabel(giver)}` : "";
  return `Classic quest “${q.quest.title}” (skill ${q.skill}, level ${q.level})${from}.`;
}

/** "2 Linen Cloth, 3 Rune Thread". */
export function itemCountsText(items: readonly CraftReagent[]): string {
  return items.map((item) => `${item.count} ${item.name}`).join(", ");
}
