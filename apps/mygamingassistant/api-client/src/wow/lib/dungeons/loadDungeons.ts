import { decodeDungeons } from "./decodeDungeons";
import { loadQuestSeen } from "../quests/loadQuestSeen";
import type { DungeonDataFiles } from "../../types/dungeons/dungeonDataFiles";
import type { DungeonsData } from "../../types/dungeons/dungeonsData";
import { decodeTravel } from "../../worldMap/decodeWorldMap";
import { decodeZone } from "../../worldMap/decodeZone";

let cached: Promise<DungeonsData> | null = null;

/** The dungeon pages' data, loaded once in its own chunks (a failed load is tried again next time). */
export function loadDungeons(): Promise<DungeonsData> {
  if (!cached) {
    cached = Promise.all([
      import("../../data/worldMap/classic/classicDungeons.json"),
      import("../../data/worldMap/foreverDungeons.json"),
      import("../../data/worldMap/classic/classicInteriors.json"),
      import("../../data/worldMap/zones.json"),
      import("../../data/worldMap/travel.json"),
      import("../../data/dungeons/classic/bossLoot.json"),
      import("../../data/dungeons/lootItems.json"),
      import("../../data/dungeons/dungeonFacts.json"),
      import("../../data/dungeons/classic/entryRequirements.json"),
      import("../../data/dungeons/classic/dungeonQuests.json"),
      import("../../data/dungeons/dungeonQuestsSeen.json"),
      import("../../data/dungeons/foreverDungeonQuests.json"),
      loadQuestSeen(),
    ]).then(([dungeons, foreverDungeons, interiors, zones, travel, bossLoot, lootItems, facts, entry, quests, seenQuests, foreverQuests, questSeen]) =>
      decodeDungeons(
        {
          dungeons: dungeons.default,
          foreverDungeons: foreverDungeons.default,
          interiors: interiors.default,
          bossLoot: bossLoot.default,
          lootItems: lootItems.default,
          facts: facts.default,
          entry: entry.default,
          quests: quests.default,
          seenQuests: seenQuests.default,
          foreverQuests: foreverQuests.default,
          questSeen,
        } as unknown as DungeonDataFiles,
        { zones: zones.default.zones.map(decodeZone), flightNodes: decodeTravel(travel.default).flightNodes },
      ),
    );
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
