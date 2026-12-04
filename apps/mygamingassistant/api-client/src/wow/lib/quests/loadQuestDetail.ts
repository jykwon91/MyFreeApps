import { decodeQuestDetail } from "./decodeQuestDetail";
import { loadDungeonInstanceSlugs } from "./dungeonSlugForInstance";
import { loadQuestItems } from "./loadQuestItems";
import { loadQuestSeen } from "./loadQuestSeen";
import { loadQuestShard } from "./loadQuestShard";
import { decodeZone } from "../../worldMap/decodeWorldMap";
import type { QuestDetailFile } from "../../types/quests/questDetailFile";
import type { QuestDetailLoad } from "../../types/quests/questDetailLoad";
import type { QuestSeenFile } from "../../types/quests/questSeenFile";
import type { WorldZone } from "../../types/worldMap";

/** One quest's page data (Classic shard + seen overlay): null `quest` when neither has it. Used by the quest page and the MGA Dungeon Quests addon's data. */
export function loadQuestDetail(questId: number): Promise<QuestDetailLoad> {
  return Promise.all([
    loadQuestShard(questId),
    loadQuestSeen(),
    loadQuestItems(),
    loadDungeonInstanceSlugs(),
    // Zones are embedded in the shard-decode step via zone names from classicQuests.
    // We use the zones from the world map but keep it lightweight:
    import("../../data/worldMap/zones.json"),
  ]).then(([shard, seenFile, itemsMap, instanceSlugs, zonesFile]) => {
    // Build a zone id → WorldZone map from zones.json
    const zonesArr = (zonesFile.default as { zones: unknown[] }).zones;
    const zones: WorldZone[] = zonesArr.map(decodeZone);
    const zoneMap = new Map<number, WorldZone>(zones.map((z) => [z.id, z]));

    const seenTyped = seenFile as unknown as QuestSeenFile;
    const shardTyped = shard as unknown as QuestDetailFile;
    const questItems = new Map(
      Array.from(itemsMap.entries()).map(([id, item]) => [id, { name: item.name, slot: item.slot }]),
    );

    const quest = decodeQuestDetail(questId, shardTyped, seenTyped, zoneMap, questItems);
    if (!quest) return { quest: null, dungeonSlug: null };

    const dungeonSlug = quest.dungeonInstanceId !== null ? (instanceSlugs.get(quest.dungeonInstanceId) ?? null) : null;
    return { quest, dungeonSlug };
  });
}
