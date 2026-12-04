import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CHANGE_SHARD_FILES } from "../wow/data/changes/changeFiles";
import { CHANGE_INDEX } from "../wow/data/changes/changeIndex";
import { CLASS_CHANGE_SHARD_FILES } from "../wow/data/changes/classChangeFiles";
import { DOWNRANK_CLASSIC_FILES, DOWNRANK_SPELL_FILES } from "../wow/data/downrank/downrankFiles";
import { CLASSIC_ITEM_SHARDS, FOREVER_ITEM_SHARDS } from "../wow/data/itemPages/itemPageShards";
import { CLASSIC_QUEST_SHARDS } from "../wow/data/quests/questShards";
import { CLASSIC_SPELLBOOK_FILES, FOREVER_SPELLBOOK_FILES } from "../wow/data/spellbook/spellbookFiles";
import { CLASSIC_TALENT_FILES, FOREVER_TALENT_FILES } from "../wow/data/talents/talentFiles";

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), "../wow/data");
const DATA_FILES = readdirSync(DATA_DIR, { recursive: true, encoding: "utf8" }).map((path) => `/${path.split("\\").join("/")}`);
const ON_DISK = DATA_FILES.filter((path) => path.endsWith(".json"));
const LOADER_SOURCES = DATA_FILES.filter((path) => /(Files|Shards)\.ts$/.test(path)).map((path) => readFileSync(join(DATA_DIR, path), "utf8"));

/** Every JSON file directly in one data folder, as `/<folder>/<name>`. */
function filesIn(folder: string, except: readonly string[] = []): string[] {
  return ON_DISK.filter((path) => path.slice(0, path.lastIndexOf("/")) === `/${folder}`)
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

  it("CLASS_CHANGE_SHARD_FILES lists the files on disk that class changes are in, and no others", () => {
    const needed = [...CHANGE_INDEX.shards.talents, ...CHANGE_INDEX.shards.spells].map((path) => `/changes/${path}`).sort();
    expect(listed("changes", CLASS_CHANGE_SHARD_FILES)).toEqual(needed);
    expect(ON_DISK).toEqual(expect.arrayContaining(needed));
  });

  it("load the file each key names", () => {
    const entries = LOADER_SOURCES.flatMap((source) => [
      ...source.matchAll(/"([^"]+\.json)": jsonFile\(\(\) => import\("([^"]+)"\)\)/g),
    ]);
    const maps = [
      FOREVER_ITEM_SHARDS, CLASSIC_ITEM_SHARDS, CLASSIC_QUEST_SHARDS, FOREVER_TALENT_FILES, CLASSIC_TALENT_FILES,
      FOREVER_SPELLBOOK_FILES, CLASSIC_SPELLBOOK_FILES, CHANGE_SHARD_FILES, CLASS_CHANGE_SHARD_FILES, DOWNRANK_SPELL_FILES, DOWNRANK_CLASSIC_FILES,
    ];
    expect(entries).toHaveLength(maps.reduce((sum, map) => sum + Object.keys(map).length, 0));
    for (const [, key, path] of entries) expect(path).toBe(key);
  });
});
