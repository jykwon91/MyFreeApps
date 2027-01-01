import { npcFor } from "../lib/npcs/npcSides";
import type { SourceLookup } from "../data/sourceDecode";
import { placeLabel } from "../food/recipeSources";
import type { CraftReagent, CraftSpecRecord } from "../types/crafting";
import { SPEC_ROW_TEXT } from "../data/professions/crafting/specRowText";
import type { SpecQuestParts } from "../types/craftSpecs/specQuestParts";
import type { SpecQuest } from "../types/craftSpecs/specQuest";
import type { PlayerFaction } from "../types/worldMap";

/** The Classic quests that teach a specialization which your faction can take. */
export function specQuestsFor(record: CraftSpecRecord | undefined, sources: SourceLookup, faction: PlayerFaction): SpecQuest[] {
  return (record?.quests ?? []).flatMap((q) => {
    const quest = sources.quest(q.id);
    return quest && (quest.side === "N" || quest.side === faction) ? [{ ...q, quest }] : [];
  });
}

/** The quest sentence in pieces, for an app that styles the title and the detail apart. */
export function specQuestParts(q: SpecQuest, faction: PlayerFaction): SpecQuestParts {
  const giver = npcFor(q.quest.givers, faction);
  return {
    title: `“${q.quest.title}”`,
    detail: `(skill ${q.skill}, level ${q.level})`,
    from: giver ? ` from ${giver.name}, ${placeLabel(giver)}` : "",
  };
}

/** "Classic quest “Title” (skill 150, level 40) from Giver, Place." */
export function specQuestText(q: SpecQuest, faction: PlayerFaction): string {
  const { title, detail, from } = specQuestParts(q, faction);
  return `${SPEC_ROW_TEXT.questLead} ${title} ${detail}${from}.`;
}

/** "2 Linen Cloth, 3 Rune Thread". */
export function itemCountsText(items: readonly CraftReagent[]): string {
  return items.map((item) => `${item.count} ${item.name}`).join(", ");
}
