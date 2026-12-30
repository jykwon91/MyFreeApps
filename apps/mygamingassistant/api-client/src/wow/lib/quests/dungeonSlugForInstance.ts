/**
 * Lightweight map from dungeon instance id → page slug, derived from
 * classicDungeons.json. The slug follows `dungeonSlug(name)` —
 * "/wow-forever/dungeons/deadmines" etc.
 */
import { dungeonSlug } from "../dungeons/dungeonSlug";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

interface ClassicDungeonsDoc {
  columns: string[];
  rows: unknown[][];
}

export const loadDungeonInstanceSlugs = memoizeUntilFailure<ReadonlyMap<number, string>>(() =>
  import("../../data/worldMap/classic/classicDungeons.json").then((file) => {
    const doc = file.default as unknown as ClassicDungeonsDoc;
    const atInstance = doc.columns.indexOf("instance");
    const atName = doc.columns.indexOf("name");
    const map = new Map<number, string>();
    for (const row of doc.rows) {
      const instanceId = row[atInstance];
      const name = row[atName];
      if (typeof instanceId === "number" && typeof name === "string") {
        map.set(instanceId, dungeonSlug(name));
      }
    }
    return map;
  }),
);
