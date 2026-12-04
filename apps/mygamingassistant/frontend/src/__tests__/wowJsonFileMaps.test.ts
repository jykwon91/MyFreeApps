import { describe, expect, it } from "vitest";
import { CHANGE_SHARD_FILES } from "@mygamingassistant/api-client/wow/data/changes/changeFiles";
import { DOWNRANK_CLASSIC_FILES, DOWNRANK_SPELL_FILES } from "@mygamingassistant/api-client/wow/data/downrank/downrankFiles";
import { CLASSIC_ITEM_SHARDS, FOREVER_ITEM_SHARDS } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageShards";
import { CLASSIC_QUEST_SHARDS } from "@mygamingassistant/api-client/wow/data/quests/questShards";
import { CLASSIC_SPELLBOOK_FILES, FOREVER_SPELLBOOK_FILES } from "@mygamingassistant/api-client/wow/data/spellbook/spellbookFiles";
import { CLASSIC_TALENT_FILES, FOREVER_TALENT_FILES } from "@mygamingassistant/api-client/wow/data/talents/talentFiles";

const DATA_DIR = "/wow-forever/data";
const ON_DISK = Object.keys(import.meta.glob("@/games/wow-forever/data/**/*.json"));
const LOADER_SOURCES = import.meta.glob<string>("@/games/wow-forever/data/**/*{Files,Shards}.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** Every JSON file directly in one data folder, as `/<folder>/<name>`. */
function filesIn(folder: string, except: readonly string[] = []): string[] {
  return ON_DISK.map((path) => path.slice(path.indexOf(DATA_DIR) + DATA_DIR.length))
    .filter((path) => path.slice(0, path.lastIndexOf("/")) === `/${folder}`)
    .filter((path) => !except.includes(path.slice(path.lastIndexOf("/") + 1)))
    .sort();
}

/** The files a loader map lists, as `/<folder>/<name>`; its keys are relative to the folder its own `.ts` file is in. */
function listed(loaderFolder: string, map: Readonly<Record<string, unknown>>): string[] {
  return Object.keys(map)
    .map((key) => new URL(key, `file:///${loaderFolder}/`).pathname)
    .sort();
}

describe("the generated data's loader maps", () => {
  // The whole path matters: Forever and Classic folders hold files of the same name.
  it.each([
    ["FOREVER_ITEM_SHARDS", listed("itemPages", FOREVER_ITEM_SHARDS), filesIn("items/pages")],
    ["CLASSIC_ITEM_SHARDS", listed("itemPages", CLASSIC_ITEM_SHARDS), filesIn("items/pages/classic", ["unseen.json"])],
    ["CLASSIC_QUEST_SHARDS", listed("quests", CLASSIC_QUEST_SHARDS), filesIn("quests/classic")],
    ["FOREVER_TALENT_FILES", listed("talents", FOREVER_TALENT_FILES), filesIn("talents")],
    ["CLASSIC_TALENT_FILES", listed("talents", CLASSIC_TALENT_FILES), filesIn("talents/classic")],
    ["FOREVER_SPELLBOOK_FILES", listed("spellbook", FOREVER_SPELLBOOK_FILES), filesIn("spellbook")],
    ["CLASSIC_SPELLBOOK_FILES", listed("spellbook", CLASSIC_SPELLBOOK_FILES), filesIn("spellbook/classic")],
    ["CHANGE_SHARD_FILES", listed("changes", CHANGE_SHARD_FILES), [...filesIn("changes", ["index.json"]), ...filesIn("changes/classic")].sort()],
    ["DOWNRANK_SPELL_FILES", listed("downrank", DOWNRANK_SPELL_FILES), filesIn("downrank")],
    ["DOWNRANK_CLASSIC_FILES", listed("downrank", DOWNRANK_CLASSIC_FILES), filesIn("downrank/classic")],
  ])("%s lists every file on disk", (_name, names, onDisk) => {
    expect(names.length).toBeGreaterThan(0);
    expect(names).toEqual(onDisk);
  });

  it("load the file each key names", () => {
    const entries = Object.values(LOADER_SOURCES).flatMap((source) => [
      ...source.matchAll(/"([^"]+\.json)": jsonFile\(\(\) => import\("([^"]+)"\)\)/g),
    ]);
    const maps = [
      FOREVER_ITEM_SHARDS, CLASSIC_ITEM_SHARDS, CLASSIC_QUEST_SHARDS, FOREVER_TALENT_FILES, CLASSIC_TALENT_FILES,
      FOREVER_SPELLBOOK_FILES, CLASSIC_SPELLBOOK_FILES, CHANGE_SHARD_FILES, DOWNRANK_SPELL_FILES, DOWNRANK_CLASSIC_FILES,
    ];
    expect(entries).toHaveLength(maps.reduce((sum, map) => sum + Object.keys(map).length, 0));
    for (const [, key, path] of entries) expect(path).toBe(key);
  });
});
