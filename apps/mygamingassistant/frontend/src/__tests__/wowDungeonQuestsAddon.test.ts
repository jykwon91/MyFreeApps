import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import addonLua from "../../addon/MGADungeonQuests/MGADungeonQuests.lua?raw";
import bisListsStandIn from "../../addon/MGADungeonQuests/BisLists.lua?raw";
import hubLua from "../../addon/MGAHub/MGAHub.lua?raw";
import addonToc from "../../addon/MGADungeonQuests/MGADungeonQuests.toc?raw";
import addonData from "../../addon/MGADungeonQuests/Data.lua?raw";
import { loadDungeons } from "@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons";
import { dungeonQuestsAddonDataLua } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/dungeonQuestsAddonDataLua";
import { dungeonQuestsAddonZip } from "@/games/wow-forever/lib/dungeonQuestsAddon/dungeonQuestsAddonZip";
import { loadDungeonQuestsAddonDetails } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/loadDungeonQuestsAddonDetails";
import { HUB_ZIP_PATHS } from "@/test/addonLua/hubZipPaths";
import { runAddonLua } from "@/test/addonLua/runAddonLua";
import { WOW_DUNGEON_QUEST_STUBS } from "@/test/addonLua/wowDungeonQuestStubs.lua";
import { DUNGEON_QUESTS_ADDON_CODE } from "@/test/addonLua/dungeonQuestsAddonCode";

// Two Alliance lines for a warlock at Deadmines (a three-step line and a lone dungeon quest), a
// warrior-only one, a Leatherworking 225 one, a Horde one; Shadowfang Keep is Horde-only; Wailing Caverns needs level 25.
const FIXTURE = `
MGADungeonQuestsData = {
  {
    key = "the-deadmines", instanceId = 36, name = "The Deadmines", levelMin = 17, levelMax = 21, aliases = {"VC", "DM"},
    players = 10, art = {button = 522352, lore = 526404},
    bosses = {
      {name = "Rhahk'Zor", portrait = 522000, loot = {
        {id = 872, name = "Rockslicer", slot = "Two-Hand", kind = "Axe", chance = 16.2},
        {id = 5187, name = "Rhahk'Zor's Hammer", slot = "Two-Hand", kind = "Mace", chance = 0.4},
      }},
      {name = "Miner Johnson"},
      {name = "Edwin VanCleef", portrait = 522001, loot = {{id = 5191, name = "Cruel Barb", slot = "One-Hand", kind = "Sword", chance = 20}}},
    },
    alliance = {
      {titles = {"The Defias Brotherhood"}, steps = {
        {id = 1, title = "Step One", level = 14, minLevel = 9, giver = "Gryan Stoutmantle", where = "Westfall 56.3, 47.5 (Sentinel Hill)", map = 1436, x = 56.3, y = 47.5, objectives = {"Collect 4 Gold Pickup Schedule"}, turnIn = "Gryan Stoutmantle"},
        {id = 2, title = "Step Two", level = 15, minLevel = 9, giver = "Gryan Stoutmantle", where = "Westfall 56.3, 47.5 (Sentinel Hill)", map = 1436, x = 56.3, y = 47.5},
        {id = 3, title = "The Defias Brotherhood", level = 22, minLevel = 14, dungeon = true, giver = "Gryan Stoutmantle", where = "Westfall 56.3, 47.5 (Sentinel Hill)", map = 1436, x = 56.3, y = 47.5, objectives = {"Kill Edwin VanCleef"}, turnIn = "Gryan Stoutmantle"},
      }},
      {titles = {"Collecting Memories"}, steps = {
        {id = 10, title = "Collecting Memories", level = 18, minLevel = 14, dungeon = true, giver = "Wilder Thistlenettle", where = "Stormwind City 65.1, 21.3", map = 9999, x = 65.1, y = 21.3, objectives = {"Collect 4 Miners' Union Card"}, turnIn = "Wilder Thistlenettle"},
      }},
      {titles = {"Warrior Only"}, classes = {"warrior"}, steps = {
        {id = 20, title = "Warrior Only", level = 20, minLevel = 15, dungeon = true},
      }},
      {titles = {"Wild Leather Armor"}, skill = {name = "Leatherworking", level = 225}, steps = {
        {id = 60, title = "Wild Leather Armor", level = 45, minLevel = 30, dungeon = true},
      }},
    },
    horde = {
      {titles = {"Horde Quest"}, steps = {{id = 30, title = "Horde Quest", level = 20, minLevel = 15, dungeon = true}}},
    },
  },
  {
    key = "shadowfang-keep", instanceId = 33, name = "Shadowfang Keep", levelMin = 22, levelMax = 30, isNew = true,
    horde = {{titles = {"Deathstalkers"}, steps = {{id = 40, title = "Deathstalkers", level = 25, minLevel = 18, dungeon = true}}}},
  },
  {
    key = "wailing-caverns", instanceId = 43, name = "Wailing Caverns", levelMin = 17, levelMax = 24,
    alliance = {{titles = {"Deep Quest"}, steps = {{id = 50, title = "Deep Quest", level = 27, minLevel = 25, dungeon = true, giver = "A Book", item = true}}}},
  },
}
`;

/** Runs the addon on the fixture, then `script` (setup + slash/fire calls); returns what it printed. */
function run(script: string, setup = ""): string[] {
  return runAddonLua(
    [
      ["Data.lua", FIXTURE],
      ["setup", setup],
      ["MGAHub.lua", hubLua],
      ...DUNGEON_QUESTS_ADDON_CODE,
      ["clear", "clear()"],
      ["test", script],
    ],
    WOW_DUNGEON_QUEST_STUBS,
  );
}

const window = (lines: string[]) => lines.filter((l) => l.startsWith("window: ")).map((l) => l.slice(8));

describe("MGA Dungeon Quests addon files", () => {
  it("Data.lua is the dungeon pages' quest lines (npx vitest run -u rewrites it)", async () => {
    const data = await loadDungeons();
    const details = await loadDungeonQuestsAddonDetails(data.dungeons);
    await expect(dungeonQuestsAddonDataLua(data.dungeons, details)).toMatchFileSnapshot("../../addon/MGADungeonQuests/Data.lua");
  }, 60_000);

  it("the real Data.lua loads and has Deadmines' Alliance lines with givers and where", () => {
    const lines = runAddonLua(
      [
        ["Data.lua", addonData],
        ["BisLists.lua", bisListsStandIn],
        ["MGAHub.lua", hubLua],
        ...DUNGEON_QUESTS_ADDON_CODE,
        ["clear", "clear()"],
        ["test", 'slash("deadmines")'],
      ],
      WOW_DUNGEON_QUEST_STUBS,
    );
    const shown = window(lines);
    expect(shown[0]).toMatch(/^Deadmines {2}level/);
    expect(shown.some((l) => /^\d+\. /.test(l))).toBe(true);
    expect(shown.some((l) => /from .+, Westfall \d/.test(l))).toBe(true);
  });

  it("the toc loads after MGA Hub, the data files before the addon and its parts after it, and saves its settings; the zip unzips into its folder and MGAHub", () => {
    expect(addonToc).toMatch(/## Interface: 16001/);
    expect(addonToc).toMatch(/## Dependencies: MGAHub\r?\n/);
    expect(addonToc).toMatch(/## SavedVariables: MGADungeonQuestsSettings\r?\n/);
    expect(addonToc).not.toContain("MGAHub.lua");
    expect(addonToc.indexOf("Data.lua")).toBeLessThan(addonToc.indexOf("MGADungeonQuests.lua\n"));
    expect(addonToc.indexOf("TurnIns.lua")).toBeLessThan(addonToc.indexOf("MGADungeonQuests.lua\n"));
    expect(addonToc.indexOf("BisLists.lua")).toBeLessThan(addonToc.indexOf("MGADungeonQuests.lua\n"));
    // Owned.lua says what you have for both parts that mark items.
    const order = ["MGADungeonQuests.lua\n", "Owned.lua", "TierZero.lua", "Bis.lua"].map((file) => addonToc.indexOf(file));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(order[0]).toBeGreaterThan(-1);
    const files = unzipSync(dungeonQuestsAddonZip("-- packed lists"));
    expect(Object.keys(files).filter((name) => !name.endsWith("/")).sort()).toEqual([
      "MGADungeonQuests/Bis.lua",
      "MGADungeonQuests/BisLists.lua",
      "MGADungeonQuests/Data.lua",
      "MGADungeonQuests/MGADungeonQuests.lua",
      "MGADungeonQuests/MGADungeonQuests.toc",
      "MGADungeonQuests/Owned.lua",
      "MGADungeonQuests/TierZero.lua",
      "MGADungeonQuests/TurnIns.lua",
      ...HUB_ZIP_PATHS.filter((name) => !name.endsWith("/")),
    ].sort());
    expect(strFromU8(files["MGADungeonQuests/MGADungeonQuests.lua"])).toBe(addonLua);
    expect(strFromU8(files["MGADungeonQuests/BisLists.lua"])).toBe("-- packed lists");
  });
});

describe("MGA Dungeon Quests checklist", () => {
  it("lists your faction's lines in order with who gives each and where, not another class's", () => {
    const shown = window(run('slash("deadmines")'));
    expect(shown).toEqual([
      "The Deadmines  levels 17-21",
      "1. The Defias Brotherhood  0 of 3 done",
      'Next: Get "Step One" from Gryan Stoutmantle, Westfall 56.3, 47.5 (Sentinel Hill).',
      "[todo] Step One (14)",
      "      from Gryan Stoutmantle, Westfall 56.3, 47.5 (Sentinel Hill)",
      "[todo] Step Two (15)",
      "      from Gryan Stoutmantle, Westfall 56.3, 47.5 (Sentinel Hill)",
      "[todo] The Defias Brotherhood (22)  (done in the dungeon)",
      "      from Gryan Stoutmantle, Westfall 56.3, 47.5 (Sentinel Hill)",
      "2. Collecting Memories  0 of 1 done",
      'Next: Get "Collecting Memories" from Wilder Thistlenettle, Stormwind City 65.1, 21.3.',
      "[todo] Collecting Memories (18)  (done in the dungeon)",
      "      from Wilder Thistlenettle, Stormwind City 65.1, 21.3",
      "Quest lines are Classic's; Forever may differ. Quests you turn in tick when the game records them.",
    ]);
  });

  it("ticks what the game says you've done, and a done step ticks the ones before it", () => {
    const shown = window(run('slash("deadmines")', "completed[2] = true"));
    expect(shown.slice(1, 6)).toEqual([
      "1. The Defias Brotherhood  2 of 3 done",
      'Next: Get "The Defias Brotherhood" from Gryan Stoutmantle, Westfall 56.3, 47.5 (Sentinel Hill).',
      "[done] Step One",
      "[done] Step Two",
      "[todo] The Defias Brotherhood (22)  (done in the dungeon)",
    ]);
  });

  it("marks quests in your log, and ready to turn in; all done says so", () => {
    const shown = window(
      run('slash("deadmines")', "completed[2] = true; completed[3] = true; questLog = { { id = 10, complete = true } }"),
    );
    expect(shown).toContain("1. The Defias Brotherhood  all done");
    expect(shown).toContain("[log] Collecting Memories (18)  (done in the dungeon)  ready to turn in");
    expect(shown).not.toContain("      from Wilder Thistlenettle, Stormwind City 65.1, 21.3");
    const inLog = window(run('slash("deadmines")', "questLog = { { id = 1 } }"));
    expect(inLog).toContain("[log] Step One (14)  in your quest log");
    const laterInLog = window(run('slash("deadmines")', "questLog = { { id = 2 } }"));
    expect(laterInLog.slice(1, 5)).toEqual([
      "1. The Defias Brotherhood  1 of 3 done",
      'Next: Finish "Step Two" (its goals are in your quest log). Then turn it in.',
      "[done] Step One",
      "[log] Step Two (15)  in your quest log",
    ]);
  });

  it("says what to do next: get it, finish its objectives, turn it in, or wait for a level", () => {
    const next = (setup: string, query = "deadmines") => window(run(`slash("${query}")`, setup)).filter((l) => l.startsWith("Next: "));
    expect(next("questLog = { { id = 1 } }")[0]).toBe(
      'Next: Finish "Step One": Collect 4 Gold Pickup Schedule. Then turn it in to Gryan Stoutmantle.',
    );
    expect(next("questLog = { { id = 1, complete = true } }")[0]).toBe('Next: Turn in "Step One" to Gryan Stoutmantle.');
    expect(next("completed[2] = true; questLog = { { id = 3 } }")[0]).toBe(
      'Next: Finish "The Defias Brotherhood" in the dungeon: Kill Edwin VanCleef. Then turn it in to Gryan Stoutmantle.',
    );
    expect(next("", "wailing")).toEqual(['Next: At level 25, get "Deep Quest" from the item A Book.']);
    expect(next('player.class = "WARRIOR"')).toContain("Next: Get \"Warrior Only\". Who gives it isn't in our data.");
    expect(next("completed[3] = true; completed[10] = true")).toEqual([]);
  });

  it("a Pin button beside a quest to pick up puts a map pin on its giver", () => {
    expect(run('slash("deadmines"); shownPins()')).toContain("pins: 1,2");
    expect(run('slash("deadmines"); shownPins()', "questLog = { { id = 1 } }")).toContain("pins: 2");
    expect(run('slash("deadmines"); shownPins()', "C_Map = nil")).toContain("pins: ");
    const pinned = run('slash("deadmines"); clear(); clickPin(1)');
    expect(pinned).toEqual([
      "waypoint: 1436 0.563 0.475",
      "supertrack: true",
      "chat: MGA Dungeon Quests: map pin on Gryan Stoutmantle, Westfall 56.3, 47.5 (Sentinel Hill). Open your map (M) to see it.",
    ]);
    expect(run('slash("deadmines"); clear(); clickPin(2)')).toEqual([
      "chat: MGA Dungeon Quests: the map can't take a pin there. Wilder Thistlenettle is at Stormwind City 65.1, 21.3.",
    ]);
    expect(run('slash("deadmines"); slash("list"); shownPins()')).toContain("pins: ");
  });

  it("a warrior gets the warrior's line; the Horde get theirs", () => {
    expect(window(run('slash("deadmines")', 'player.class = "WARRIOR"'))).toContain("3. Warrior Only  0 of 1 done");
    const horde = window(run('slash("deadmines")', 'player.faction = "Horde"'));
    expect(horde).toContain("1. Horde Quest  0 of 1 done");
    expect(horde.join("\n")).not.toMatch(/Defias/);
  });

  it("a profession line shows only to those with the profession, saying when their skill is too low", () => {
    const lw = (rank: number) => window(run('slash("deadmines")', `player.skills = { {name = "Leatherworking", rank = ${rank}} }`));
    expect(window(run('slash("deadmines")')).join(" ")).not.toMatch(/Wild Leather/);
    expect(lw(200)).toContain("3. Wild Leather Armor  0 of 1 done");
    expect(lw(200)).toContain("Needs Leatherworking 225 (you have 200)");
    expect(lw(230)).toContain("3. Wild Leather Armor  0 of 1 done");
    expect(lw(230).join(" ")).not.toMatch(/Needs Leatherworking/);
    expect(window(run('slash("deadmines")', "GetSkillLineInfo = nil"))).toContain("3. Wild Leather Armor  0 of 1 done");
    // Can't read the professions in full: hide nothing.
    expect(window(run('slash("deadmines")', "player.skillsCollapsed = true"))).toContain("3. Wild Leather Armor  0 of 1 done");
    expect(window(run('slash("deadmines")', 'player.locale = "deDE"'))).toContain("3. Wild Leather Armor  0 of 1 done");
  });

  it("reads your professions through GetProfessions on a client without GetSkillLineInfo (Forever)", () => {
    const forever = (rank: number) =>
      "GetNumSkillLines = nil; GetSkillLineInfo = nil; " +
      "GetProfessions = function() return 1, nil end; " +
      `GetProfessionInfo = function(i) if i == 1 then return "Leatherworking", 0, ${rank}, 300, 0, 0, 165 end end`;
    const shown = (rank: number) => window(run('slash("deadmines")', forever(rank)));
    expect(shown(200)).toContain("3. Wild Leather Armor  0 of 1 done");
    expect(shown(200)).toContain("Needs Leatherworking 225 (you have 200)");
    expect(shown(230).join(" ")).not.toMatch(/Needs Leatherworking/);
    // A profession you don't have still hides its line.
    const none = window(run('slash("deadmines")', forever(200).replace('"Leatherworking"', '"Mining"')));
    expect(none.join(" ")).not.toMatch(/Wild Leather/);
  });

  it("says when a quest needs a higher level, and names an item that starts one", () => {
    const shown = window(run('slash("wailing")'));
    expect(shown).toContain("[todo] Deep Quest (27)  (done in the dungeon)  needs level 25");
    expect(shown).toContain("      from the item A Book");
  });

  it("finds a quest under a collapsed header by asking for it by id", () => {
    const viaIsOnQuest = window(run('slash("deadmines")', "C_QuestLog.IsOnQuest = function(id) return id == 2 end"));
    expect(viaIsOnQuest).toContain("[log] Step Two (15)  in your quest log");
    const viaIndex = window(
      run('slash("deadmines")', "C_QuestLog = nil; function GetQuestLogIndexByID(id) return id == 10 and 7 or 0 end; function IsQuestComplete(id) return id == 10 end"),
    );
    expect(viaIndex).toContain("[log] Collecting Memories (18)  (done in the dungeon)  ready to turn in");
  });

  it("works with the older quest log globals", () => {
    const shown = window(run('slash("deadmines")', "C_QuestLog = nil; completed[1] = true; questLog = { { id = 2 } }"));
    expect(shown).toContain("[done] Step One");
    expect(shown).toContain("[log] Step Two (15)  in your quest log");
    expect(shown).toContain("1. The Defias Brotherhood  1 of 3 done");
  });

  it("re-draws when you turn a quest in while it's open", () => {
    const lines = run('slash("deadmines"); clear(); completed[1] = true; fire("QUEST_TURNED_IN")');
    expect(window(lines)).toContain("[done] Step One");
  });
});

describe("MGA Dungeon Quests journal pages", () => {
  const only = (lines: string[], prefix: string) => lines.filter((l) => l.startsWith(prefix));

  it("a dungeon opens on its quests with its bosses down the left, portraits falling back to the default", () => {
    const lines = run('slash("deadmines"); shownBosses(); shownCrumbs()');
    expect(window(lines)[0]).toBe("The Deadmines  levels 17-21");
    expect(only(lines, "boss: ")).toEqual([
      "boss: Rhahk'Zor | portrait 522000",
      "boss: Miner Johnson | portrait 521744",
      "boss: Edwin VanCleef | portrait 522001",
    ]);
    expect(lines).toContain("crumbs: Home > The Deadmines");
  });

  it("a boss opens its loot, with the chance per kill; the dungeon's name goes back to all of it", () => {
    const boss = run('slash("deadmines"); clear(); clickBoss(1); shownLoot(); shownCrumbs()');
    expect(window(boss)).toEqual(["Rhahk'Zor", "Drop chances are Classic's; Forever may differ."]);
    expect(only(boss, "loot: ")).toEqual([
      "loot: Rockslicer | Two-Hand, Axe | 16%",
      "loot: Rhahk'Zor's Hammer | Two-Hand, Mace | 0.4%",
    ]);
    expect(boss).toContain("crumbs: Home > The Deadmines > Rhahk'Zor");
    const all = run('slash("deadmines"); clickBoss(1); clear(); clickCrumb(); shownLoot(); shownCrumbs()');
    expect(window(all)[0]).toBe("The Deadmines loot");
    expect(only(all, "loot: ")).toEqual([
      "loot: Rockslicer | Two-Hand, Axe - Rhahk'Zor | 16%",
      "loot: Rhahk'Zor's Hammer | Two-Hand, Mace - Rhahk'Zor | 0.4%",
      "loot: Cruel Barb | One-Hand, Sword - Edwin VanCleef | 20%",
    ]);
    expect(all).toContain("crumbs: Home > The Deadmines");
  });

  it("a boss with no loot says so, and leaving the Loot tab clears the boss", () => {
    expect(window(run('slash("deadmines"); clear(); clickBoss(2)'))).toEqual(["Miner Johnson", "No loot listed here."]);
    const quests = run('slash("deadmines"); clickBoss(1); clear(); clickTab(1); shownLoot(); shownCrumbs()');
    expect(window(quests)[0]).toBe("The Deadmines  levels 17-21");
    expect(only(quests, "loot: ")).toEqual([]);
    expect(quests).toContain("crumbs: Home > The Deadmines");
  });

  it("the Overview tab gives the dungeon's facts", () => {
    expect(window(run('slash("deadmines"); clear(); clickTab(2)'))).toEqual(["The Deadmines", "Levels 17-21", "Up to 10 players", "3 bosses", "4 quests to pick up"]);
    expect(window(run('slash("shadowfang"); clear(); clickTab(2)'))).toEqual(["Shadowfang Keep", "Levels 22-30", "New in WoW Forever"]);
  });

  it("a Pin button doesn't follow you to another tab, even with a line before it that has none", () => {
    const pins = run('slash("deadmines"); shownPins(); clickTab(3); shownPins()', "questLog = { { id = 1 } }");
    expect(pins.filter((l) => l.startsWith("pins: "))).toEqual(["pins: 2", "pins: "]);
  });

  it("colours an item by its quality under either name the client has for item info", () => {
    const colours = "ITEM_QUALITY_COLORS = { [3] = { hex = '|cff0070dd' } }";
    const script = 'slash("deadmines"); clickBoss(1); shownLootColours()';
    const seen = (setup: string) => run(script, `${colours}; ${setup}`).filter((l) => l.startsWith("colour: "));
    expect(seen("function GetItemInfo() return 'Rockslicer', 'link', 3 end")[0]).toBe("colour: |cff0070ddRockslicer|r");
    expect(seen("C_Item = { GetItemInfo = function() return 'Rockslicer', 'link', 3 end }")[0]).toBe("colour: |cff0070ddRockslicer|r");
    expect(seen("")[0]).toBe("colour: Rockslicer");
  });

  it("redraws the Loot tab once when a batch of items arrives, and leaves other tabs alone", () => {
    const timers = "pending = {}; C_Timer = { After = function(_, fn) pending[#pending + 1] = fn end }";
    const arrive = 'clear(); fire("GET_ITEM_INFO_RECEIVED"); fire("GET_ITEM_INFO_RECEIVED")';
    const onLoot = run(`slash("deadmines"); clickBoss(1); ${arrive}; out[#out + 1] = "queued: " .. #pending; pending[1]()`, timers);
    expect(onLoot).toContain("queued: 1");
    expect(window(onLoot)[0]).toBe("Rhahk'Zor");
    expect(window(run(`slash("deadmines"); ${arrive}`))).toEqual([]);
  });

  it("a dungeon with no quests for you still opens, and says so", () => {
    expect(window(run('slash("shadowfang")'))).toContain("No quests to pick up for this dungeon for your faction and class.");
  });

  it("every dungeon in the real Data.lua is on the grid, with bosses", () => {
    const lines = runAddonLua(
      [
        ["Data.lua", addonData],
        ["MGAHub.lua", hubLua],
        ...DUNGEON_QUESTS_ADDON_CODE,
        ["clear", "clear()"],
        ["test", 'slash("list"); shownRows(); slash("deadmines"); shownBosses(); clickBoss(1); shownLoot()'],
      ],
      WOW_DUNGEON_QUEST_STUBS,
    );
    expect(only(lines, "row: ").length).toBeGreaterThanOrEqual(28);
    expect(only(lines, "boss: ").length).toBeGreaterThan(3);
    expect(lines.some((l) => l.startsWith("boss: ") && !l.endsWith("portrait 521744"))).toBe(true);
  });
});

describe("MGA Dungeon Quests split dungeons", () => {
  // Blackrock Spire run in two parts, with a quest done in the upper part.
  const SPLIT = `
MGADungeonQuestsData = {
  {
    key = "blackrock-spire", instanceId = 229, name = "Blackrock Spire", levelMin = 53, levelMax = 53, aliases = {"LBRS", "UBRS"},
    bosses = {
      {name = "Highlord Omokk", section = "Lower Blackrock Spire"},
      {name = "Overlord Wyrmthalak", section = "Lower Blackrock Spire", loot = {{id = 13143, name = "Mark of the Dragon Lord", slot = "Finger", chance = 4}}},
      {name = "Pyroguard Emberseer", section = "Upper Blackrock Spire", loot = {{id = 12905, name = "Wildfire Cape", slot = "Back", chance = 9}}},
      {name = "General Drakkisath", section = "Upper Blackrock Spire"},
    },
    alliance = {{titles = {"General Drakkisath's Demise"}, steps = {{id = 70, title = "General Drakkisath's Demise", level = 60, minLevel = 55, dungeon = true}}}},
  },
}
`;
  const runSplit = (script: string, setup = "") =>
    runAddonLua(
      [
        ["Data.lua", SPLIT],
        ["setup", setup],
        ["MGAHub.lua", hubLua],
        ...DUNGEON_QUESTS_ADDON_CODE,
        ["clear", "clear()"],
        ["test", script],
      ],
      WOW_DUNGEON_QUEST_STUBS,
    );
  const listed = (lines: string[]) => lines.filter((l) => l.startsWith("part: ") || l.startsWith("boss: "));

  it("heads each part's bosses with the part's name; a dungeon that isn't split has no headings", () => {
    expect(listed(runSplit('slash("ubrs"); clear(); shownBossList()'))).toEqual([
      "part: Lower Blackrock Spire",
      "boss: Highlord Omokk",
      "boss: Overlord Wyrmthalak",
      "part: Upper Blackrock Spire",
      "boss: Pyroguard Emberseer",
      "boss: General Drakkisath",
    ]);
    expect(listed(run('slash("deadmines"); clear(); shownBossList()'))).toEqual([
      "boss: Rhahk'Zor",
      "boss: Miner Johnson",
      "boss: Edwin VanCleef",
    ]);
  });

  it("a boss under a later part still opens its own loot", () => {
    expect(window(runSplit('slash("ubrs"); clear(); clickBoss(3)'))).toEqual(["Pyroguard Emberseer", "Drop chances are Classic's; Forever may differ."]);
  });

  it("after the last boss of a part, says don't leave yet; after one before it, only what's still to do", () => {
    const setup = 'questLog = { { id = 70, title = "General Drakkisath\'s Demise", objectives = { { "General Drakkisath slain: 0/1", false } } } }';
    const kill = (boss: string) => `instance = { type = "party", id = 229 }; fire("PLAYER_ENTERING_WORLD"); clear(); fire("ENCOUNTER_END", 1, "${boss}", 1, 5, 1)`;
    expect(runSplit(kill("Overlord Wyrmthalak"), setup)).toEqual([
      "chat: MGA Dungeon Quests: don't leave yet. Still to do in Blackrock Spire: General Drakkisath's Demise (General Drakkisath slain: 0/1).",
      "warning: Don't leave yet: 1 quest unfinished here",
    ]);
    expect(runSplit(kill("Highlord Omokk"), setup)).toEqual([
      "chat: MGA Dungeon Quests: Still to do in Blackrock Spire: General Drakkisath's Demise (General Drakkisath slain: 0/1).",
    ]);
  });

  it("the real Data.lua heads Blackrock Spire's bosses Lower then Upper", () => {
    const lines = runAddonLua(
      [
        ["Data.lua", addonData],
        ["MGAHub.lua", hubLua],
        ...DUNGEON_QUESTS_ADDON_CODE,
        ["clear", "clear()"],
        ["test", 'slash("lbrs"); clear(); shownBossList()'],
      ],
      WOW_DUNGEON_QUEST_STUBS,
    );
    const shown = listed(lines);
    expect(shown.filter((l) => l.startsWith("part: "))).toEqual(["part: Lower Blackrock Spire", "part: Upper Blackrock Spire"]);
    // A boss's button may also name a Tier 0 piece it drops ("General Drakkisath // Your Tier 0: ...").
    const at = (boss: string) => shown.findIndex((l) => l.startsWith(`boss: ${boss}`));
    const upper = shown.indexOf("part: Upper Blackrock Spire");
    expect(at("Highlord Omokk")).toBe(1);
    expect(at("Overlord Wyrmthalak")).toBeLessThan(upper);
    expect(at("General Drakkisath")).toBeGreaterThan(upper);
  });
});

describe("MGA Dungeon Quests routes", () => {
  const STORMWIND = "position = { x = -8832.8, y = 478.6, c = 0 }";
  const SENTINEL_HILL = "position = { x = -10628.9, y = 1036.7, c = 0 }";
  const TELDRASSIL = "{ giver = 'Someone', where = 'Darnassus', map = 1457, x = 40, y = 50 }";

  function runReal(script: string, setup = ""): string[] {
    return runAddonLua(
      [
        ["Data.lua", addonData],
        ["setup", setup],
        ["MGAHub.lua", hubLua],
        ...DUNGEON_QUESTS_ADDON_CODE,
        ["clear", "clear()"],
        ["test", script],
      ],
      WOW_DUNGEON_QUEST_STUBS,
    );
  }
  const chat = (lines: string[]) => lines.filter((l) => l.startsWith("chat: "));
  const toDoor = 'slash("deadmines"); clickTab(2); clear(); clickDoorRoute()';

  it("routes from where you stand by flight, then on foot, and pins the first leg", () => {
    const lines = runReal(`${toDoor}; shownRoute()`, STORMWIND);
    expect(chat(lines).join("\n")).toContain("1. Take the flight to Sentinel Hill, Westfall");
    expect(chat(lines).join("\n")).toContain("2. Walk to Deadmines entrance, Westfall");
    expect(lines.find((l) => l.startsWith("route: "))).toContain("1 of 2: Take the flight to Sentinel Hill, Westfall");
    expect(lines.some((l) => l.startsWith("waypoint: 1436 "))).toBe(true);
  });

  it("moves to the next leg as you arrive, and ends at the last", () => {
    const landed = runReal(`${toDoor}; ${SENTINEL_HILL}; clear(); tickRoute(); shownRoute()`, STORMWIND);
    expect(landed.find((l) => l.startsWith("route: "))).toContain("2 of 2: Walk to Deadmines entrance");
    const there = runReal(
      `${toDoor}; local d = MGADungeonQuests.Find("deadmines").door; local s = MGADungeonQuestsTravel.zones[d.map];
       position = { x = s[3] - d.y / 100 * (s[3] - s[2]), y = s[5] - d.x / 100 * (s[5] - s[4]), c = s[1] };
       clear(); tickRoute(); shownRoute()`,
      STORMWIND,
    );
    expect(there).toContain("chat: MGA Dungeon Quests: you've reached Deadmines entrance.");
    expect(there).toContain("route: none");
    expect(there).toContain("waypoint cleared");
  });

  it("Stop ends the route and takes the pin away", () => {
    const lines = runReal(`${toDoor}; clear(); clickRouteStop(); shownRoute()`, STORMWIND);
    expect(lines).toEqual(["waypoint cleared", "route: none"]);
  });

  it("crosses the sea on what your faction can ride", () => {
    const alliance = chat(runReal(`MGADungeonQuests.StartRoute(${TELDRASSIL})`, STORMWIND)).join("\n");
    expect(alliance).toContain("Take the boat to");
    const horde = chat(
      runReal(`MGADungeonQuests.StartRoute(${TELDRASSIL})`, `player.faction = "Horde"; position = { x = 1500, y = 300, c = 0 }`),
    ).join("\n");
    expect(horde).toContain("Take the zeppelin to");
    expect(horde).not.toContain("Take the boat to Auberdine");
  });

  it("flies only the paths you know, once a flight master has shown them", () => {
    const taxi = "C_TaxiMap = { GetAllTaxiNodes = function() return { { nodeID = 2, state = 0 }, { nodeID = 4, state = 2 } } end }";
    const lines = runReal(`fire("TAXIMAP_OPENED"); ${toDoor}`, `${STORMWIND}; ${taxi}`);
    expect(chat(lines).join("\n")).not.toContain("Take the flight");
    expect(chat(lines).join("\n")).toContain("1. Walk to Deadmines entrance");
    const known = "C_TaxiMap = { GetAllTaxiNodes = function() return { { nodeID = 2, state = 0 }, { nodeID = 4, state = 1 } } end }";
    const flown = chat(runReal(`fire("TAXIMAP_OPENED"); ${toDoor}`, `${STORMWIND}; ${known}`)).join("\n");
    expect(flown).toContain("1. Take the flight to Sentinel Hill, Westfall");
    expect(flown).not.toContain("It counts every flight path");
  });

  it("only warns about flight paths when the route flies", () => {
    expect(chat(runReal(toDoor, STORMWIND)).join("\n")).toContain("It counts every flight path");
    const onFoot = `MGADungeonQuests.StartRoute({ giver = 'Near', where = 'Stormwind', map = 1453, x = 66, y = 66 })`;
    expect(chat(runReal(onFoot, STORMWIND)).join("\n")).not.toContain("It counts every flight path");
  });

  it("a new route that can only pin ends the one you were on", () => {
    const lines = runReal(`${toDoor}; position = nil; clear(); MGADungeonQuests.StartRoute(${TELDRASSIL}); shownRoute()`, STORMWIND);
    expect(lines).toContain("route: none");
    expect(lines).toContain("chat: MGA Dungeon Quests: map pin on Someone, Darnassus. Open your map (M) to see it.");
  });

  it("going into an instance ends the route; a loading screen out in the world plans it again", () => {
    const inside = runReal(`${toDoor}; position = nil; instance = { type = "party", id = 36 }; fire("PLAYER_ENTERING_WORLD"); shownRoute()`, STORMWIND);
    expect(inside).toContain("route: none");
    const moved = runReal(`${toDoor}; ${SENTINEL_HILL}; clear(); fire("PLAYER_ENTERING_WORLD"); shownRoute()`, STORMWIND);
    expect(moved.find((l) => l.startsWith("route: "))).toContain("1 of 1: Walk to Deadmines entrance");
  });

  it("leaves a pin of your own alone when no route pinned anything", () => {
    expect(run("MGADungeonQuests.StopRoute()")).not.toContain("waypoint cleared");
  });

  it("sends you to the giver, then who takes it back, then the dungeon's door", () => {
    const script = `
      local d = { name = "Deadmines", door = { map = 1436, x = 42, y = 71, where = "Westfall 42.0, 71.0" } }
      local step = { giver = "Gryan", where = "W", map = 1436, x = 56, y = 47, dungeon = true, turnIn = "Wilder", turnInWhere = "SW", turnInMap = 1453, turnInX = 65, turnInY = 21 }
      for _, state in ipairs({ false, true, "complete" }) do out[#out + 1] = "target: " .. MGADungeonQuests.RouteTarget(step, state, d).giver end
      out[#out + 1] = "no spot: " .. tostring(MGADungeonQuests.RouteTarget({ title = "x" }, "complete", d))`;
    expect(run(script).filter((l) => /^(target|no spot)/.test(l))).toEqual([
      "target: Gryan",
      "target: Deadmines entrance",
      "target: Wilder",
      "no spot: nil",
    ]);
  });

  it("inside an instance it falls back to a map pin", () => {
    const lines = runReal(toDoor);
    expect(chat(lines).join("\n")).toContain("map pin on Deadmines entrance");
    expect(runReal(`${toDoor}; shownRoute()`).filter((l) => l.startsWith("route: "))).toEqual(["route: none"]);
  });
});

describe("MGA Dungeon Quests list and slash command", () => {
  it("the grid shows every dungeon, how many quests to pick up and its art; a button opens one, Home returns", () => {
    const lines = run('slash("list"); shownRows()', "questLog = { { id = 10 } }");
    expect(lines.filter((l) => l.startsWith("row: "))).toEqual([
      "row: The Deadmines | levels 17-21 | 3 quests to pick up | art 522352",
      "row: Shadowfang Keep | levels 22-30 |  | art 521746",
      "row: Wailing Caverns | levels 17-24 | 1 quest to pick up | art 521746",
    ]);
    const opened = run('slash("list"); clear(); clickRow(3)');
    expect(window(opened)[0]).toBe("Wailing Caverns  levels 17-24");
    const back = run('slash("wailing"); clear(); clickBack(); shownRows()');
    expect(back.filter((l) => l.startsWith("row: "))).toHaveLength(3);
  });

  it("/mgadq opens the dungeon you're in, else the list; an unknown name says so", () => {
    expect(window(run('instance = { type = "party", id = 36 }; slash("")'))[0]).toBe("The Deadmines  levels 17-21");
    expect(run('slash(""); shownRows()').filter((l) => l.startsWith("row: "))).toHaveLength(3);
    expect(window(run('slash("vc")'))[0]).toBe("The Deadmines  levels 17-21");
    expect(run('slash("zzz")')).toContain('chat: MGA Dungeon Quests: no dungeon matches "zzz". /mgadq list shows them all.');
  });

  it("entering a dungeon reminds you of quests you haven't picked up, until turned off", () => {
    expect(run('instance = { type = "party", id = 36 }; fire("PLAYER_ENTERING_WORLD")')).toEqual([
      "chat: MGA Dungeon Quests: The Deadmines: 4 quests for it you haven't picked up. The MGA menu opens the journal.",
    ]);
    const allPicked = "completed[3] = true; questLog = { { id = 10 } }";
    expect(run('instance = { type = "party", id = 36 }; fire("PLAYER_ENTERING_WORLD")', allPicked)).toEqual([]);
    expect(run('fire("PLAYER_ENTERING_WORLD")')).toEqual([]);
    expect(run('slash("remind off"); clear(); instance = { type = "party", id = 36 }; fire("PLAYER_ENTERING_WORLD")')).toEqual([]);
  });

  it("reminds once per visit, not on a reload, and waits for the quest log when the client has timers", () => {
    const enter = 'instance = { type = "party", id = 36 }; fire("PLAYER_ENTERING_WORLD")';
    const leave = 'instance = nil; fire("PLAYER_ENTERING_WORLD")';
    expect(run(`${enter}; ${enter}`)).toHaveLength(1);
    expect(run(`${enter}; ${leave}; ${enter}`)).toHaveLength(2);
    expect(run('instance = { type = "party", id = 36 }; fire("PLAYER_ENTERING_WORLD", false, true)')).toEqual([]);
    const timers = "pending = {}; C_Timer = { After = function(_, fn) pending[#pending + 1] = fn end }";
    expect(run(enter, timers)).toEqual([]);
    expect(run(`${enter}; pending[1]()`, timers)).toHaveLength(1);
  });
});

describe("MGA Dungeon Quests dungeon focus", () => {
  const enter = 'instance = { type = "party", id = 36 }; fire("PLAYER_ENTERING_WORLD")';
  const leave = 'instance = nil; fire("PLAYER_ENTERING_WORLD")';
  const vanCleef = 'questLog = { { id = 3, title = "The Defias Brotherhood", objectives = { { "Edwin VanCleef slain: 0/1", false } } } }';
  const focus = (lines: string[]) => lines.filter((l) => l.startsWith("focus"));
  const chat = (lines: string[]) => lines.filter((l) => l.startsWith("chat: ") && !l.includes("haven't picked up"));

  it("inside a dungeon, tracks only its quests: objectives live from the quest log, then what's done", () => {
    const setup = `questLog = {
      { id = 3, objectives = { { "Edwin VanCleef slain: 0/1", false } } },
      { id = 10, complete = true },
    }`;
    expect(focus(run(`${enter}; clear(); shownFocus()`, setup))).toEqual([
      "focus: The Deadmines quests",
      "focus| To do here",
      "focus| The Defias Brotherhood",
      "focus|    - Edwin VanCleef slain: 0/1",
      "focus| Done - turn in when you're out",
      "focus| [done] Collecting Memories",
    ]);
  });

  it("names the dungeon's quests you never picked up, with who gives them and where", () => {
    expect(focus(run(`${enter}; clear(); shownFocus()`))).toEqual([
      "focus: The Deadmines quests",
      "focus| Not picked up - you'd miss these",
      "focus| The Defias Brotherhood",
      "focus|    from Gryan Stoutmantle, Westfall 56.3, 47.5 (Sentinel Hill)",
      "focus| Collecting Memories",
      "focus|    from Wilder Thistlenettle, Stormwind City 65.1, 21.3",
    ]);
  });

  it("ticks an objective as you finish it, and says when everything is done", () => {
    const progress = `${enter}; questLog[1].objectives[1] = { "Edwin VanCleef slain: 1/1", true }; fire("QUEST_LOG_UPDATE"); clear(); shownFocus()`;
    expect(focus(run(progress, `${vanCleef}; completed[10] = true`))).toContain("focus|    [done] Edwin VanCleef slain: 1/1");
    expect(focus(run(`${enter}; clear(); shownFocus()`, "completed[3] = true; completed[10] = true"))).toEqual([
      "focus: The Deadmines quests",
      "focus| Every quest for this dungeon is done.",
    ]);
  });

  it("falls back to the quest's objectives from our data when the client can't list them", () => {
    const old = `${vanCleef}; C_QuestLog.GetQuestObjectives = nil; completed[10] = true`;
    expect(focus(run(`${enter}; clear(); shownFocus()`, old))).toContain("focus|    - Kill Edwin VanCleef");
    const leaderBoards = `${old}; function GetNumQuestLeaderBoards() return 1 end
      function GetQuestLogLeaderBoard() return "Edwin VanCleef slain: 0/1", "monster", nil end`;
    expect(focus(run(`${enter}; clear(); shownFocus()`, leaderBoards))).toContain("focus|    - Edwin VanCleef slain: 0/1");
  });

  it("shows nothing out in the world, or in a dungeon with no quests for you", () => {
    expect(focus(run('fire("PLAYER_ENTERING_WORLD"); shownFocus()'))).toEqual(["focus: none"]);
    expect(focus(run('instance = { type = "party", id = 43 }; player.level = 1; fire("PLAYER_ENTERING_WORLD"); shownFocus()'))).not.toEqual(["focus: none"]);
    expect(focus(run('instance = { type = "party", id = 33 }; fire("PLAYER_ENTERING_WORLD"); shownFocus()'))).toEqual(["focus: none"]);
  });

  it("the quest tracker shows only the dungeon's quests inside, a quest picked up there joins, and it goes back on leaving", () => {
    const setup = 'questLog = { { id = 99 }, { id = 3 } }; watched = { 99, 3 }';
    expect(run(`${enter}; clear(); shownWatched()`, setup)).toEqual(["watched: 3"]);
    expect(run(`${enter}; questLog[3] = { id = 10 }; fire("QUEST_ACCEPTED", 3, 10); clear(); shownWatched()`, setup)).toEqual([
      "watched: 3,10",
    ]);
    expect(run(`${enter}; questLog[3] = { id = 10 }; fire("QUEST_ACCEPTED", 3, 10); ${leave}; clear(); shownWatched()`, setup)).toContain(
      "watched: 3,99",
    );
  });

  it("Forever's watch list by quest id, and Questie's tracker, show only the dungeon's quests inside and come back after", () => {
    const setup = 'useModernWatch(); useQuestie({ [99] = true, [3] = true, [98] = true }); questLog = { { id = 99 }, { id = 3 }, { id = 98 } }; watched = { 99 }';
    expect(run(`${enter}; clear(); shownQuestie(); shownWatched()`, setup)).toEqual(["questie: 3", "watched: 3"]);
    expect(run(`${enter}; ${leave}; clear(); shownQuestie()`, setup)).toContain("questie: 99,3,98");
  });

  it("a quest with no level yet (a dungeon Forever added) shows without one", () => {
    const data = FIXTURE.replace('{id = 3, title = "The Defias Brotherhood", level = 22, minLevel = 14,', '{id = 3, title = "The Defias Brotherhood",');
    expect(data).not.toBe(FIXTURE);
    const lines = runAddonLua(
      [["Data.lua", data], ["MGAHub.lua", hubLua], ...DUNGEON_QUESTS_ADDON_CODE, ["clear", "clear()"], ["test", 'slash("deadmines")']],
      WOW_DUNGEON_QUEST_STUBS,
    );
    expect(window(lines).some((l) => l.includes("The Defias Brotherhood") && !l.includes("(22)"))).toBe(true);
  });

  it("a reload inside keeps what the tracker showed before the dungeon", () => {
    const setup = 'questLog = { { id = 99 }, { id = 3 } }; watched = { 99 }';
    const reload = 'fire("PLAYER_ENTERING_WORLD", false, true)';
    expect(run(`${enter}; ${reload}; ${leave}; clear(); shownWatched()`, setup)).toContain("watched: 99");
  });

  it("after a boss dies, says what's still to do; after the last boss, on screen too", () => {
    const kill = (boss: string) => `${enter}; clear(); fire("ENCOUNTER_END", 1, "${boss}", 1, 5, 1)`;
    expect(run(kill("Rhahk'Zor"), vanCleef)).toEqual([
      "chat: MGA Dungeon Quests: Still to do in The Deadmines: The Defias Brotherhood (Edwin VanCleef slain: 0/1).",
    ]);
    expect(run(kill("Edwin VanCleef"), vanCleef)).toEqual([
      "chat: MGA Dungeon Quests: don't leave yet. Still to do in The Deadmines: The Defias Brotherhood (Edwin VanCleef slain: 0/1).",
      "warning: Don't leave yet: 1 quest unfinished here",
    ]);
    expect(run(`${kill("Edwin VanCleef")}`, "questLog = { { id = 3, complete = true } }")).toEqual([]);
    expect(run(`${enter}; clear(); fire("ENCOUNTER_END", 1, "Edwin VanCleef", 1, 5, 0)`, vanCleef)).toEqual([]);
  });

  it("leaving with a quest unfinished says what, and leaving with them done says nothing", () => {
    expect(run(`${enter}; clear(); ${leave}`, vanCleef)).toEqual([
      "chat: MGA Dungeon Quests: you left The Deadmines with these unfinished: The Defias Brotherhood (Edwin VanCleef slain: 0/1).",
      "warning: You left The Deadmines with quests unfinished",
    ]);
    expect(chat(run(`${enter}; clear(); ${leave}`, "questLog = { { id = 3, complete = true } }"))).toEqual([]);
  });

  it("/mgadq focus off turns it all off and gives the tracker back; the X hides it for this visit only", () => {
    const setup = `${vanCleef}; questLog[2] = { id = 99 }; watched = { 99 }`;
    expect(run(`${enter}; slash("focus off"); clear(); shownFocus(); shownWatched(); ${leave}`, setup)).toEqual([
      "focus: none",
      "watched: 99",
    ]);
    expect(run('slash("focus off")')).toEqual(["chat: MGA Dungeon Quests: dungeon focus off."]);
    expect(focus(run(`${enter}; clickFocusClose(); fire("QUEST_LOG_UPDATE"); clear(); shownFocus()`, vanCleef))).toEqual(["focus: none"]);
    expect(focus(run(`${enter}; clickFocusClose(); ${leave}; ${enter}; clear(); shownFocus()`, vanCleef))[0]).toBe("focus: The Deadmines quests");
  });
});

describe("MGA Dungeon Quests in the MGA hub", () => {
  it("lists the journal, turn-ins and writs under a Dungeon Quests heading", () => {
    const lines = run('fire("PLAYER_LOGIN"); MGAHub.OpenMenu(); table.insert(out, table.concat(menuLines(), " | "))');
    expect(lines.slice(-1)[0]).toMatch(/^\[Dungeon Quests\] \| .+ \| - \| Settings$/);
    expect(lines.slice(-1)[0]).toContain("Dungeon journal");
  });

  it("saves its three toggles in the same settings the slash commands do", () => {
    const viaSettings = run('fire("PLAYER_LOGIN"); click(MGADungeonQuestsOptions_pins); click(MGADungeonQuestsOptions_remind); click(MGADungeonQuestsOptions_focus); local s = MGADungeonQuestsSettings; table.insert(out, tostring(s.turnInPins) .. " " .. tostring(s.remind) .. " " .. tostring(s.focus))');
    const viaSlash = run('slash("pins off"); slash("remind off"); slash("focus off"); local s = MGADungeonQuestsSettings; table.insert(out, tostring(s.turnInPins) .. " " .. tostring(s.remind) .. " " .. tostring(s.focus))');
    expect(viaSettings.slice(-1)[0]).toBe("false false false");
    expect(viaSlash.slice(-1)[0]).toBe("false false false");
  });
});

describe("MGA Dungeon Quests Tier 0", () => {
  const only = (lines: string[], prefix: string) => lines.filter((l) => l.startsWith(prefix));
  // A made-up warlock set over the fixture's drops: the Head is Rhahk'Zor's second item, the Chest VanCleef's,
  // and no boss has the Waist. Rhahk'Zor's first item is a mage piece. Tests fill `worn`, `bags` and `bank`.
  const TIER_ZERO = `
    MGADungeonQuestsTierZeroData = {
      warlock = {name = "Test Raiment", upgradeName = "Better Raiment", pieces = {
        {id = 5187, name = "Test Hood", slot = "Head", upgrades = {9001}},
        {id = 5191, name = "Test Robe", slot = "Chest", upgrades = {9002}},
        {id = 9100, name = "Test Belt", slot = "Waist", bindOnEquip = true, upgrades = {9003}},
      }},
      mage = {name = "Other Regalia", upgradeName = "Other Better", pieces = {{id = 872, name = "Other Hat", slot = "Head", upgrades = {}}}},
    }
    worn, bags, bank, bankCounts = {}, {}, {}, true
    function GetInventoryItemID(_, slot) return worn[slot] end
    -- A client that counts the bank only while it can (bankCounts).
    function GetItemCount(id, withBank) return (bags[id] or 0) + ((withBank and bankCounts and bank[id]) or 0) end
  `;
  const t0 = (script: string, setup = ""): string[] => run(script, `${TIER_ZERO}\n${setup}`);

  it("puts your piece first on a boss's loot and marks it, and another class's piece with its class", () => {
    expect(only(t0('slash("deadmines"); clickBoss(1); clear(); shownLoot()'), "loot: ")).toEqual([
      "loot: Rhahk'Zor's Hammer | Your Tier 0: need - Two-Hand, Mace | 0.4%",
      "loot: Rockslicer | Tier 0 (Mage) - Two-Hand, Axe | 16%",
    ]);
    // Over the whole dungeon the tag takes the slot's place, beside the boss.
    expect(only(t0('slash("deadmines"); clickTab(3); clear(); shownLoot()'), "loot: ")).toEqual([
      "loot: Rhahk'Zor's Hammer | Your Tier 0: need - Rhahk'Zor | 0.4%",
      "loot: Rockslicer | Tier 0 (Mage) - Rhahk'Zor | 16%",
      "loot: Cruel Barb | Your Tier 0: need - Edwin VanCleef | 20%",
    ]);
  });

  it("says you have a piece you carry, and drops a piece you've upgraded from the loot", () => {
    const lines = only(t0('bags[5187] = 1; worn[5] = 9002; slash("deadmines"); clickTab(3); clear(); shownLoot()'), "loot: ");
    expect(lines[0]).toContain("Your Tier 0: have - Rhahk'Zor");
    expect(lines).toHaveLength(2);
    expect(lines.join("\n")).not.toContain("Cruel Barb");
  });

  it("names the slot on a boss's button only while you need it, redrawing when your bags change", () => {
    const lines = t0('slash("deadmines"); clear(); shownBosses(); bags[5187] = 1; fire("BAG_UPDATE_DELAYED"); shownBosses()');
    const bosses = only(lines, "boss: ");
    expect(bosses[0]).toBe("boss: Rhahk'Zor // Your Tier 0: Head | portrait 522000");
    expect(bosses[2]).toBe("boss: Edwin VanCleef // Your Tier 0: Chest | portrait 522001");
    expect(bosses[3]).toBe("boss: Rhahk'Zor | portrait 522000");
  });

  it("opens your checklist: what to get by dungeon, what no boss drops, and what you have", () => {
    const lines = t0('worn[1] = 5187; slash("t0"); shownBosses(); shownCrumbs()');
    expect(window(lines)).toEqual([
      "Test Raiment (Tier 0): you have 1 of 3",
      "The Deadmines - 1 to get",
      "Chest: Test Robe - Edwin VanCleef 20%",
      "Not in any boss's loot",
      "Waist: Test Belt (Bind on Equip)",
      "In Classic these are random dungeon drops. They're Bind on Equip, so check the Auction House.",
      "You have",
      "Head: Test Hood (equipped)",
      "Sources and drop chances are Classic's; Forever may differ. A Better Raiment piece counts for its slot. " +
        "Your bank hasn't been checked yet: open it once so pieces stored there count.",
    ]);
    expect(only(lines, "boss: ")).toEqual(["boss: The Deadmines // 1 to get | portrait 521744"]);
    expect(lines).toContain("crumbs: Home > Your Tier 0");
  });

  it("goes from a dungeon on the checklist to its loot", () => {
    const lines = t0('slash("t0"); clear(); clickBoss(1); shownCrumbs()');
    expect(window(lines)).toContain("The Deadmines loot");
    expect(lines).toContain("crumbs: Home > The Deadmines");
  });

  it("remembers what was in your bank once you've opened it, and forgets what you took out and lost", () => {
    const away = t0('bank[5187] = 1; fire("BANKFRAME_OPENED"); bankCounts = false; slash("t0")');
    expect(window(away)).toContain("Head: Test Hood (bank)");
    expect(window(away).join(" ")).not.toContain("hasn't been checked");
    const gone = t0('bank[5187] = 1; fire("BANKFRAME_OPENED"); bank[5187] = nil; fire("PLAYERBANKSLOTS_CHANGED"); clear(); slash("t0")');
    expect(window(gone)[0]).toBe("Test Raiment (Tier 0): you have 0 of 3");
  });

  it("follows pieces in and out of bank bags while the bank is open", () => {
    const into = t0('fire("BANKFRAME_OPENED"); bank[5187] = 1; fire("BAG_UPDATE_DELAYED"); fire("BANKFRAME_CLOSED"); bankCounts = false; clear(); slash("t0")');
    expect(window(into)).toContain("Head: Test Hood (bank)");
    const out = t0('bank[5187] = 1; fire("BANKFRAME_OPENED"); bank[5187] = nil; fire("BAG_UPDATE_DELAYED"); fire("BANKFRAME_CLOSED"); clear(); slash("t0")');
    expect(window(out)[0]).toBe("Test Raiment (Tier 0): you have 0 of 3");
  });

  it("keeps what it remembers when bank events arrive with the bank closed", () => {
    const lines = t0(
      'bank[5187] = 1; fire("BANKFRAME_OPENED"); fire("BANKFRAME_CLOSED"); bankCounts = false; ' +
        'fire("PLAYERBANKSLOTS_CHANGED"); fire("BAG_UPDATE_DELAYED"); clear(); slash("t0")',
    );
    expect(window(lines)).toContain("Head: Test Hood (bank)");
    // And a bank never opened stays unread, however many slot events arrive.
    expect(window(t0('fire("PLAYERBANKSLOTS_CHANGED"); slash("t0")')).join(" ")).toContain("hasn't been checked");
  });

  it("says so when your class has no set listed", () => {
    expect(t0('slash("t0")', 'player.class = "WARRIOR"')).toContain("chat: MGA Dungeon Quests: there's no Tier 0 set listed for your class.");
  });

  it("with the real data, a warlock's Dreadmist: six from bosses, the Belt and Bracers from none", () => {
    const lines = window(
      runAddonLua(
        [["Data.lua", addonData], ["MGAHub.lua", hubLua], ...DUNGEON_QUESTS_ADDON_CODE, ["clear", "clear()"], ["test", 'slash("t0")']],
        WOW_DUNGEON_QUEST_STUBS,
      ),
    );
    expect(lines[0]).toBe("Dreadmist Raiment (Tier 0): you have 0 of 8");
    expect(lines.filter((l) => l.endsWith(" to get"))).toEqual(["Scholomance - 3 to get", "Stratholme - 2 to get", "Blackrock Spire - 1 to get"]);
    const loose = lines.indexOf("Not in any boss's loot");
    expect(lines.slice(loose + 1, loose + 3)).toEqual(["Wrist: Dreadmist Bracers (Bind on Equip)", "Waist: Dreadmist Belt (Bind on Equip)"]);
  });
});

describe("MGA Dungeon Quests BiS lists", () => {
  const only = (lines: string[], prefix: string) => lines.filter((l) => l.startsWith(prefix));
  // Two Affliction Warlock lists over the fixture's drops (pre-raid: VanCleef's Cruel Barb, a vendor ring, a hood
  // nobody knows; raid: Rhahk'Zor's Rockslicer and a raid hood) and a Mage list with Rhahk'Zor's Hammer.
  const BIS = `
    local function both(place, detail) return {place = place, detail = detail} end
    MGADungeonQuestsBisData = {
      packed = "9 Dec 2026",
      lists = {
        {name = "Affli pre-raid", class = "warlock", className = "Warlock", spec = "affliction", tag = "pre-raid BiS", rank = 2, items = {
          {id = 5191, name = "Cruel Barb", slot = "Main hand", group = "weapons", alliance = both("The Deadmines", "Drops from Edwin VanCleef"), horde = both("The Deadmines", "Drops from Edwin VanCleef")},
          {id = 9200, name = "Test Ring", slot = "Ring 1", group = "finger", alliance = both("Stormwind City", "Buy from Ally Vendor, Trade District (60, 70)"), horde = both("Orgrimmar", "Buy from Horde Vendor, Valley of Honor (40, 50)")},
          {id = 9201, name = "Test Hood", slot = "Head", group = "head", alliance = both("Not known yet", "Nobody knows."), horde = both("Not known yet", "Nobody knows.")},
        }},
        {name = "Affli raid", class = "warlock", className = "Warlock", spec = "affliction", tag = "BiS", rank = 3, items = {
          {id = 872, name = "Rockslicer", slot = "Two-hand weapon", group = "weapons", alliance = both("The Deadmines", "Drops from Rhahk'Zor"), horde = both("The Deadmines", "Drops from Rhahk'Zor")},
          {id = 9300, name = "Raid Hood", slot = "Head", group = "head", alliance = both("Molten Core", "Raid drop from Ragnaros"), horde = both("Molten Core", "Raid drop from Ragnaros")},
        }},
        {name = "Mage list", class = "mage", className = "Mage", spec = "fire", tag = "BiS", rank = 3, items = {
          {id = 5187, name = "Rhahk'Zor's Hammer", slot = "Two-hand weapon", group = "weapons", alliance = both("The Deadmines", "Drops from Rhahk'Zor"), horde = both("The Deadmines", "Drops from Rhahk'Zor")},
        }},
      },
    }
    worn, bags, bank, bankCounts = {}, {}, {}, true
    function GetInventoryItemID(_, slot) return worn[slot] end
    function GetItemCount(id, withBank) return (bags[id] or 0) + ((withBank and bankCounts and bank[id]) or 0) end
  `;
  const bis = (script: string, setup = ""): string[] => run(script, `${BIS}\n${setup}`);
  const PACKED = "From your lists on 9 Dec 2026: Affli pre-raid, Affli raid. Changed one? Download the addon again from the site's Dungeons page.";

  it("tags your class's list items on boss loot and lists them first; another class's list is left alone", () => {
    expect(only(bis('slash("deadmines"); clickTab(3); clear(); shownLoot()'), "loot: ")).toEqual([
      "loot: Rockslicer | Your BiS: need - Rhahk'Zor | 16%",
      "loot: Rhahk'Zor's Hammer | Two-Hand, Mace - Rhahk'Zor | 0.4%",
      "loot: Cruel Barb | Your pre-raid BiS: need - Edwin VanCleef | 20%",
    ]);
    expect(only(bis('slash("deadmines"); clickTab(3); clear(); shownLoot()', 'player.class = "MAGE"'), "loot: ")[0]).toBe(
      "loot: Rhahk'Zor's Hammer | Your BiS: need - Rhahk'Zor | 0.4%",
    );
  });

  it("says have for an item you carry, and replaced once you have every item a later list of the same spec puts there", () => {
    const carried = only(bis('bags[5191] = 1; slash("deadmines"); clickTab(3); clear(); shownLoot()'), "loot: ");
    expect(carried[2]).toBe("loot: Cruel Barb | Your pre-raid BiS: have - Edwin VanCleef | 20%");
    const replaced = only(bis('worn[16] = 872; slash("deadmines"); clickTab(3); clear(); shownLoot()'), "loot: ");
    expect(replaced[0]).toBe("loot: Rockslicer | Your BiS: have - Rhahk'Zor | 16%");
    expect(replaced[2]).toBe("loot: Cruel Barb | Your pre-raid BiS: replaced - Edwin VanCleef | 20%");
    // Another spec's raid list replaces nothing.
    const otherSpec = only(bis('worn[16] = 872; slash("deadmines"); clickTab(3); clear(); shownLoot()', "MGADungeonQuestsBisData.lists[2].spec = 'destruction'"), "loot: ");
    expect(otherSpec[2]).toBe("loot: Cruel Barb | Your pre-raid BiS: need - Edwin VanCleef | 20%");
  });

  it("names the slots you still need on a boss's button, with Tier 0's in one line; your list's tag wins on a set piece", () => {
    const tierZero = `MGADungeonQuestsTierZeroData = { warlock = {name = "Test Raiment", upgradeName = "Better", pieces = {
      {id = 5187, name = "Test Helm", slot = "Head", upgrades = {}}, {id = 5191, name = "Test Barb", slot = "Chest", upgrades = {}}}} }`;
    expect(only(bis('slash("deadmines"); clear(); shownBosses()', tierZero), "boss: ")).toEqual([
      "boss: Rhahk'Zor // Your BiS, Tier 0: Two-hand weapon, Head | portrait 522000",
      "boss: Miner Johnson | portrait 521744",
      "boss: Edwin VanCleef // Your BiS, Tier 0: Main hand, Chest | portrait 522001",
    ]);
    expect(only(bis('slash("deadmines"); clickBoss(3); clear(); shownLoot()', tierZero), "loot: ")).toEqual([
      "loot: Cruel Barb | Your pre-raid BiS: need - One-Hand, Sword | 20%",
    ]);
    expect(only(bis('bags[5191] = 1; slash("deadmines"); clear(); shownBosses()'), "boss: ")[2]).toBe("boss: Edwin VanCleef | portrait 522001");
  });

  it("counts a listed Tier 0 piece you've upgraded as had, as its loot is left out", () => {
    const tierZero = `MGADungeonQuestsTierZeroData = { warlock = {name = "Test Raiment", upgradeName = "Better", pieces = {
      {id = 5191, name = "Test Barb", slot = "Chest", upgrades = {9002}}}} }`;
    const upgraded = `${tierZero}\n worn[5] = 9002`;
    expect(only(bis('slash("deadmines"); clickTab(3); clear(); shownLoot()', upgraded), "loot: ").join("\n")).not.toContain("Cruel Barb");
    expect(only(bis('slash("deadmines"); clear(); shownBosses()', upgraded), "boss: ")[2]).toBe("boss: Edwin VanCleef | portrait 522001");
    const page = window(bis('slash("bis")', upgraded));
    expect(page[0]).toBe("Your BiS lists: you have 1 of 5");
    expect(page[page.indexOf("You have") + 1]).toBe("Main hand: Cruel Barb (pre-raid BiS) - upgraded");
  });

  it("opens Your BiS: what to get by dungeon, what no boss drops and how to get it for your faction", () => {
    const lines = bis('slash("bis"); shownBosses(); shownCrumbs()');
    expect(window(lines)).toEqual([
      "Your BiS lists: you have 0 of 5",
      PACKED,
      "The Deadmines - 2 to get",
      "Main hand: Cruel Barb (pre-raid BiS) - Edwin VanCleef 20%",
      "Two-hand weapon: Rockslicer (BiS) - Rhahk'Zor 16%",
      "Not in any boss's loot",
      "Ring 1: Test Ring (pre-raid BiS) - Stormwind City: Buy from Ally Vendor, Trade District (60, 70)",
      "Head: Test Hood (pre-raid BiS) - Not known yet: Nobody knows.",
      "Head: Raid Hood (BiS) - Molten Core: Raid drop from Ragnaros",
      "Sources and drop chances are Classic's; Forever may differ. Items in your mailbox count once you take them out. " +
        "Your bank hasn't been checked yet: open it once so items stored there count.",
    ]);
    expect(only(lines, "boss: ")).toEqual(["boss: The Deadmines // 2 to get | portrait 521744"]);
    expect(lines).toContain("crumbs: Home > Your BiS");
    expect(window(bis('slash("bis")', 'player.faction = "Horde"'))).toContain(
      "Ring 1: Test Ring (pre-raid BiS) - Orgrimmar: Buy from Horde Vendor, Valley of Honor (40, 50)",
    );
  });

  it("an item several bosses drop is one line: the best chance first, then how many more", () => {
    const shared = `
      local bosses = MGADungeonQuestsData[1].bosses
      bosses[1].loot[#bosses[1].loot + 1] = {id = 5191, name = "Cruel Barb", slot = "One-Hand", kind = "Sword", chance = 1.1}
      bosses[2].loot = {{id = 5191, name = "Cruel Barb", slot = "One-Hand", kind = "Sword", chance = 3.6}}`;
    const three = window(bis('slash("bis")', shared));
    expect(three.filter((l) => l.includes("Cruel Barb"))).toEqual([
      "Main hand: Cruel Barb (pre-raid BiS) - Edwin VanCleef 20%, Miner Johnson 3.6% and 1 more boss",
    ]);
    expect(three).toContain("The Deadmines - 2 to get");
    const two = window(bis('slash("bis")', shared.replace(/bosses\[1\]\.loot\[[^\n]+/, "")));
    expect(two).toContain("Main hand: Cruel Barb (pre-raid BiS) - Edwin VanCleef 20%, Miner Johnson 3.6%");
  });

  it("puts what you have and what a later list replaced in their own blocks, out of the count", () => {
    const lines = window(bis('worn[16] = 872; bags[9300] = 1; slash("bis")'));
    expect(lines[0]).toBe("Your BiS lists: you have 2 of 3");
    expect(lines.slice(lines.indexOf("You have"))).toEqual([
      "You have",
      "Two-hand weapon: Rockslicer (BiS) - equipped",
      "Head: Raid Hood (BiS) - bags",
      "Replaced by a later list",
      "Main hand: Cruel Barb (pre-raid BiS) - you have your BiS pick there",
      "Head: Test Hood (pre-raid BiS) - you have your BiS pick there",
      "Sources and drop chances are Classic's; Forever may differ. Items in your mailbox count once you take them out. " +
        "Your bank hasn't been checked yet: open it once so items stored there count.",
    ]);
  });

  it("remembers list items in the bank, and keeps what Tier 0 remembered before 2.11", () => {
    const banked = window(bis('bank[9200] = 1; fire("BANKFRAME_OPENED"); fire("BANKFRAME_CLOSED"); bankCounts = false; clear(); slash("bis")'));
    expect(banked).toContain("Ring 1: Test Ring (pre-raid BiS) - bank");
    expect(banked.join(" ")).not.toContain("hasn't been checked");
    const before = window(bis('slash("bis")', "MGADungeonQuestsCharacter = { tierZeroBank = { [9200] = true }, tierZeroBankSeen = true }"));
    expect(before).toContain("Ring 1: Test Ring (pre-raid BiS) - bank");
    expect(before.join(" ")).not.toContain("hasn't been checked");
  });

  it("a character whose class has no list gets the view saying so, in chat too", () => {
    const lines = bis('slash("bis"); table.insert(out, "bis crumb: " .. tostring(MGADungeonQuestsBis:IsShown()))', 'player.class = "PRIEST"');
    const say =
      "this download has no BiS list for your Priest, only Affli pre-raid (Warlock), Affli raid (Warlock), Mage list (Mage). " +
      "Make one on the site (Best gear, My lists), then download the addon again from the Dungeons page.";
    expect(lines).toContain(`chat: MGA Dungeon Quests: ${say}`);
    expect(window(lines)).toContain("No list for your class");
    expect(window(lines)).toContain(say.replace(/^t/, "T"));
    expect(lines).toContain("bis crumb: true");
  });

  it("with the lists the repo ships (none), there's no Your BiS button and the menu and slash command say how to get one", () => {
    const lines = runAddonLua(
      [
        ["Data.lua", FIXTURE],
        ["BisLists.lua", bisListsStandIn],
        ["MGAHub.lua", hubLua],
        ...DUNGEON_QUESTS_ADDON_CODE,
        ["clear", "clear()"],
        ["test", 'slash("list"); table.insert(out, "bis crumb: " .. tostring(MGADungeonQuestsBis:IsShown())); slash("bis"); fire("PLAYER_LOGIN"); MGAHub.OpenMenu(); table.insert(out, table.concat(menuLines(), " | "))'],
      ],
      WOW_DUNGEON_QUEST_STUBS,
    );
    expect(lines).toContain("bis crumb: false");
    expect(lines).toContain(
      "chat: MGA Dungeon Quests: this download has no BiS lists. Make one on the site (Best gear, My lists), then download the addon again from the Dungeons page.",
    );
    expect(lines.slice(-1)[0]).toContain("Your BiS");
  });
});
