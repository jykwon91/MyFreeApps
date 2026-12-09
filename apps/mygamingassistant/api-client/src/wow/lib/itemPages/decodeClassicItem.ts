import { createInstanceDecoder } from "../../data/instanceDecode";
import { createInstanceDropDecoder } from "../../data/instanceDropDecode";
import { createSourceLookup } from "../../data/sourceDecode";
import { createSpotDecoder } from "../../data/spotDecode";
import type { ClassicItemShardFile } from "../../types/itemPages/classicItemShardFile";
import type { ItemPageSources } from "../../types/itemPages/itemPageSources";
import type { ItemQuest } from "../../types/itemPages/itemQuest";
import { decodeQuestStart } from "./decodeQuestStart";

/** "cmangos/classic-db@ec4f596" for the footnote. */
export function classicSourceName(file: Pick<ClassicItemShardFile, "source">): string {
  return `${file.source.repo}@${file.source.commit.slice(0, 7)}`;
}

/**
 * One item's Classic sources from its shard. Vendors, open-world drops and
 * containers decode with the food pages' decoder; quests keep their level to
 * pick up, class and how they start when no giver is on the map; dungeon /
 * raid drops get their instance.
 */
export function decodeClassicItem(file: ClassicItemShardFile, itemId: number): ItemPageSources {
  const raw = file.items[String(itemId)];
  const lookup = createSourceLookup({
    source: classicSourceName(file),
    zones: file.zones,
    territory: file.territory,
    quests: file.quests,
    recipes: {},
    reagents: raw ? { [String(itemId)]: raw } : {},
  });
  const { spotAt } = createSpotDecoder(file.zones, file.territory);
  const instanceDrops = createInstanceDropDecoder(file.instances, spotAt);
  const instance = createInstanceDecoder(file.instances, spotAt);

  const quests = (raw?.quests ?? []).flatMap((id): ItemQuest[] => {
    const quest = lookup.quest(id);
    const row = file.quests[String(id)];
    if (!quest || !row) return [];
    const start = decodeQuestStart(row[8], instance, spotAt);
    return [{ ...quest, minLevel: Number(row[5]), classes: String(row[6] ?? ""), hasPage: row[7] === true, start }];
  });
  return {
    // Quests are listed once, below, with their level to pick up and class.
    sources: { ...lookup.reagent(itemId), quests: [] },
    quests,
    instanceDrops: instanceDrops(raw?.instance),
    moreInstanceDrops: raw?.instance?.more ?? 0,
  };
}
