/**
 * Loading a file lazily keeps it out of memory, not out of the app: Metro bundles whatever any `import()` names.
 * So a loader map that lists files the phone never asks for still ships them.
 */
import { WOW_CLASSES } from "@mygamingassistant/api-client/wow/data/classes";
import { readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { bundledFiles } from "../test-support/bundledModules";

const APP_DIR = resolve(__dirname, "../app");
const DATA_DIR = resolve(__dirname, "../../api-client/src/wow/data");
const ROUTES = readdirSync(APP_DIR, { recursive: true, encoding: "utf8" })
  .filter((path) => /\.tsx?$/.test(path))
  .map((path) => join(APP_DIR, path));
const DATA = bundledFiles(ROUTES).filter((path) => path.startsWith(DATA_DIR) && path.endsWith(".json"));
const NAMES = DATA.map((path) => relative(DATA_DIR, path).split("\\").join("/"));
/**
 * Room for data to grow with a patch, not for another feed to slip in. Raise it only with a page that reads the new data, and
 * say what it measured:
 * - character sheet (talents, recipe colours, reputation groups): 1.64 MB to 1.95 MB
 * - item list and the 128 item page shards (3.37 MB): to 5.4 MB
 * - Changes screen: 5.25 MB measured before it; its four item, quest and zone shards (1.29 MB) and the item sheet it reaches: to 6.78 MB
 * - Writs (writs.json, 27 KB): 6.81 MB
 * - Crates (crates.json, 8.7 KB, 12 KB on disk): 6.82 MB
 * - Library (library.json, 7.3 KB, 8 KB on disk): 6.826 MB
 * - Rares (rares.json 9.8 KB and rareSpawns.json 62.8 KB): 6.898 MB measured, 1.7 KB left, so the ceiling stayed
 * - Quests: questIndex.json 278,655 B, questSeen.json 85,291 B, questRewardItems.json 68,505 B, the 64 quest shards 1,623,248 B
 *   (one is read per quest page, but Metro bundles all 64), zones.json 9,526 B, classicDungeons.json 3,691 B, and the item
 *   shards' hasPage flag +7,699 B: 8,974,917 B measured (the Hermes bundles grew 1.88 MB); the ceiling is that plus about 80 KB.
 *   (classicInteriors.json was left out then: no quest page read it. The dungeon pages do.)
 * - Dungeons (381,242 B in ten new files): dungeonQuests.json 159,184 B, travel.json 89,561 B (read only to find each dungeon's nearest flight
 *   paths; the World Map page needs it whole later, so precomputing the few hundred bytes of answers would save nothing lasting),
 *   lootItems.json 47,890 B, foreverDungeonQuests.json 41,430 B, classicInteriors.json 14,239 B, dungeonQuestsSeen.json 13,801 B,
 *   bossLoot.json 12,142 B, foreverDungeons.json 2,444 B, dungeonFacts.json 375 B and entryRequirements.json 176 B: 9,356,159 B
 *   measured; the ceiling is that plus about 80 KB. classicDungeons.json and zones.json were already in.
 * - The 71346 refresh (397 new Forever items, three new bosses and the 25% food rebalance):
 *   9,606,288 B measured; the ceiling is that plus about 80 KB.
 * - Vendors and Reputation (1,709,927 B on top of main's 11,968,633 B, 13,678,560 B in all, measured after rebasing onto the Food PR, whose own ceiling was 12,048,000; the first measurement, before the 71139 refresh, was 1,606,353 B): the page logic is the website's, so it reads the same files. The
 *   item list items.json (the largest, 1.3 MB) (the vendors' stats and the reputation page's "good for your class" tags), gearFacts.json, gearSources.json,
 *   vendorItems.json, vendorSources.json, reputationRewards.json and reputationRewardSources.json; the ceiling is the total plus about 80 KB. These were the first screens to need the item list on the
 *   phone, so items.json left the "unread" list below (it now names a feed no screen reads).
 * - Talent calculator: no new file. The character sheet's `useTalentClass` already bundles all 18 (`talents/<class>.json` and
 *   `talents/classic/<class>.json`, 9 classes each), and the calculator's own icons come from the icon build number alone.
 * - Drop-only recipes (the seven crafting recipe files 1,064,981 B, classic/sources.json 606,019 B, classic/trainerSkills.json 14,489 B, and
 *   character/recipeSpells.json for the recipes a character knows): the page builds every profession's drop-only recipes at once,
 *   so it needs them all: 11,222,472 B measured; the ceiling is that plus about 80 KB.
 * - Professions and Recipes screens add item categories (133 KB) and the gathering data on top of the crafting files above
 *   (which Drop-only recipes already brought in): 11,956,841 B measured with every screen; the ceiling is that plus about 80 KB.
 * - Food (What should I eat?): foods.json, classic/recipeSources.json and classic/trainerSkills.json were already bundled by the
 *   Professions and Recipes screens; only consumables.json (11,475 B) is new: 11,968,316 B measured (11,956,841 B before it); the
 *   ceiling is that plus about 80 KB.
 * - Trainers: only worldMap/classic/classicServices.json (147,556 B) is new: the class trainers and the profession trainers. The rank
 *   trainers (classicRankTrainers.json) and what each trainer teaches (trainerNpcSpells.json) came with the Professions and Recipes
 *   screens, as did the class spellbooks, zones.json, the icon map and the recipe book (crafting files, item categories, foods,
 *   recipeSpells.json). 13,826,116 B measured with every screen (13,678,560 B before Trainers; 13,758,000 B was the ceiling then); the
 *   ceiling is that plus about 80 KB.
 * - Making gold: only gold/classic/goldFarms.json (55,481 B) is new; the herb ranking reads the gathering data (Classic sources, zones) that the
 *   Professions screens already bundle. 13,881,597 B measured with every screen (13,826,116 B before it; 13,906,000 B was the ceiling then); the
 *   ceiling is that plus about 80 KB.
 * - Legacy planner: only legacy/legacy.json (18,495 B) is new; its icons come from the icon build number alone. 13,900,092 B measured with every
 *   screen (13,881,597 B before it; 13,962,000 B was the ceiling then); the ceiling is that plus about 80 KB.
 * - Playstyle builds: only verification/items.json (43,129 B) is new, read for the six numbers in the footnote's "item facts checked against" line
 *   (`useItemCheck`); the ranking reads the gear and item files Best gear already needs. 13,943,221 B measured with every screen (13,900,092 B
 *   before it; 13,980,000 B was the ceiling then); the ceiling is that plus about 80 KB.
 * - Best gear: no new file (the item list, gearFacts.json, gearSources.json and the footnote's verification/items.json were all already read by
 *   Vendors, Compare and Playstyle builds); the total is still 13,943,221 B and the ceiling is unchanged.
 * - Pre-raid BiS plan: three files are new. preBis/foreverQuests.json (28,740 B) says which Forever quests Blizzard's API lists; worldMap/classic/classicQuests.json
 *   (281,534 B) holds each Classic quest's giver, turn-in and goals, read for the quest chains and where each starts and ends; advisor/valuableSpells.json (28 B). The plan reads
 *   the World Map through `loadPreBisWorld`, which takes only zones.json (zone names and continents) and that quest file, so the map's masks, areas, services, travel and
 *   interiors files are not pulled in for it. Everything else it reads (items, gear, crafting, quests, reputation, dungeons, zones) was in already. 14,253,523 B measured
 *   with every screen (13,943,221 B before it; 14,024,000 B was the ceiling then); the ceiling is that plus about 80 KB.
 * - Farm the materials: only farm/classic/farmDrops.json (482,712 B) is new, read for the mobs that drop each material of a recipe (the drop chance, spawn count and
 *   where). The recipe book, the seven crafting files, the Classic sources and the food sources it joins them to were in already (Recipes, Professions, Drop-only recipes,
 *   Food); its rows' website map link drops pins the app's World Map doesn't draw yet, so they stay text and no map file came in with it. 14,736,235 B measured with every screen (14,253,523 B before it; 14,334,000 B
 *   was the ceiling then); the ceiling is that plus about 80 KB.
 * - World Map (find a place and see it on the map): three files are new, the outlines a tap reads to open the zone under it
 *   (worldMap/mapMasks.json, 69,479 B), the area names a spot is described by (worldMap/areas.json, 41,743 B) and the NPC index the search
 *   reads (worldMap/classic/classicCreatures.json, 406,542 B, loaded only once the search is first used or an ?npc= link names an NPC that
 *   isn't a service or quest giver, but Metro bundles it all the same).
 *   The services, quests, zones, travel, dungeons and interiors files were in already (Trainers, Pre-raid BiS, Dungeons). 15,253,999 B measured
 *   with every screen (14,736,235 B before it; 14,816,000 B was the ceiling then); the ceiling is that plus about 80 KB.
 * - Ask: no new file. Every lookup Claude can ask the phone to run reads data a screen above already bundles (the World Map files, items, dungeons,
 *   rares, gold farms, profession routes, icons); the walk graphs it can use for walked routes are not bundled (straight-line estimates instead).
 *   The total and the ceiling are unchanged.
 * - Guild screen (Firsts, Titles, Roster): only guild/talentTrees.json (1,665 B) is new, the index that names each member's main spec; the icon map, the
 *   profession skill lines and the class colours are code or files already read. The enchant, resist-fight and simulation files of the website's other
 *   guild tabs are not read by this screen. 15,255,664 B measured with every screen (15,253,999 B before it; 15,334,000 B was the ceiling then); the
 *   ceiling is that plus about 80 KB.
 * - Guild Home tab: no new file. The leaderboards, hero, quest and hot-race logic and words are code, the shout-out and the board tiles read the members the
 *   guild response carries, and the medallion icons are the line icons the Titles tab already draws. The total (15,255,664 B) and the ceiling are unchanged.
 * - Guild Who can craft? tab: no new file. The search is the server's; the recipe icons and links are the recipe book the Recipes and Trainers screens already
 *   load (loaded here only once something is searched) with the Blizzard-id map recipeSpells.json that Recipe drops already loads, and the class icons come from classDetails.json, which the Classes screen already bundles. The total
 *   (15,255,664 B) and the ceiling are unchanged.
 * - Guild Help each other tab: only guild/enchantAppliers.json (40,703 B) is new, the armor kits and quest / vendor enchants the ranking offers. Everything else it
 *   reads (the seven crafting files, the item list, gearFacts.json, the recipe-ability map recipeSpells.json, the talent-tree index, the recipe book for icons and links) was in
 *   already. The tab loads as its own chunk, opened with the tab, so the route file reads none of it. 15,296,367 B measured with every screen (15,255,664 B before it;
 *   15,336,000 B was the ceiling then); the ceiling is that plus about 80 KB.
 * - Guild Help each other, Resistance fights view: only guild/resistFights.json (5,102 B), the boss fights the guild simulation runs. It is read by a hook (`useRetryableLoad(route.isResist ? loadResistFights : null)` in `GuildHelp`,
 *   an `import()`) only once the view is open, so neither the route file nor the Upgrades view reads it (`wowGuildWithoutBigData` fails on an eager import by the route, `wowGuildHelpWithoutFights` on one by the Help tab). 15,301,469 B measured
 *   with every screen (15,296,367 B before it; 15,376,000 B was the ceiling then); the ceiling is that plus about 80 KB.
 * - Advisor (What should I be doing?): four files are new, all read by the checks through `loadAdvisorData` (an `import()` the route file never reaches, so
 *   `wowAdvisorWithoutBigData` holds): lootAddon/itemEffects.json (287,822 B, the effects the gear score can't count), advisor/questRewards.json (150,990 B, the quests
 *   that reward gear), advisor/professionRecipes.json (76,047 B, each profession's recipe list) and advisor/cooldownCrafts.json (4,476 B). Everything else the
 *   advice reads (the pre-raid plan, the recipe book, reputation, quests, trainers, prices, the icon map) was in already. 15,820,804 B measured with every
 *   screen (15,301,469 B before it; 15,382,000 B was the ceiling then); the ceiling is that plus about 80 KB.
 * - Raid preparation: three files are new. raidPrep/raidPrep.json (56,308 B) is the raid list, the consumables by role and the item facts; raidPrep/classic/sources.json
 *   (20,289 B) says where each consumable's reagents come from; verification/raidPrepItems.json (302 B) is the item list the "checked against" tag reads (reached through
 *   raidPrepRaids and the proof tags, which the menu also imports). `loadRaidPrep` reads the first two (an `import()` the route file never reaches, so `wowRaidPrepWithoutBigData`
 *   holds). About 15.8 KB of raidPrep.json is Onyxia's Lair only (13,964 B of consumables and 1,855 B of attunement steps): it ships unused until the Onyxia screen (the next PR)
 *   reads it. The recipe, crafting, item, icon, gear and plan files the screen reads were in already. 15,897,703 B measured with every screen (15,820,804 B before it, plus
 *   56,308 + 20,289 + 302 = 76,899 B; 15,900,000 B was the ceiling then); the ceiling is that plus about 80 KB.
 * - Raid preparation, Onyxia's Lair: no new file. The raid's consumables and attunement steps (the 15.8 KB of raidPrep.json that shipped unused) are now read, and the
 *   quest details and resistance gear it loads (`loadAttunement`, `loadResistGear`) are static imports of the screen's code, but the DATA files they read are lazy
 *   `import()`s the route file never reaches (`wowRaidPrepWithoutBigData` holds), read only when Onyxia's Get in or Resistance stage opens: the zones and quest-giver files
 *   (`loadPreBisWorld`, not the whole World Map), the quest shards and the pre-raid plan's files, all in already. The total (15,897,703 B) and the ceiling are unchanged.
 * - Goal planner: no new file. The plan reads the World Map files (zones, travel, services, quests and the NPC index), the seven crafting files, the recipe book, the rank
 *   trainers, the food data and the icon map, all in already (World Map, Professions, Recipes, Food). The food data (foods.json and food/classic/recipeSources.json) is read
 *   through `loadGoalFoodData`, an `import()` the route file never reaches (`wowGoalPlannerWithoutBigData` holds); the crafting files, the World Map and the recipe book were
 *   already lazy. Measured with every screen before and after the screen was added: 15,897,703 B both times (323 files), so the total and the ceiling are unchanged.
 * - A route that reaches an item sheet adds the 250 KB recipe item file, never the seven crafting files.
 */
const DATA_CEILING_BYTES = 15_978_000;

describe("the generated data the phone app ships", () => {
  it("follows the screens' lazy loads", () => {
    const read = ["changes/classic/talents.json", "changes/classic/spells.json", "changes/items.json", "changes/itemsNew.json", "changes/quests.json", "changes/zones.json", "races/races.json", "hunterPets/hunterPets.json", "hunterPets/classic/tamableBeasts.json", "spellbook/mage.json", "spellbook/classic/mage.json", "macros/macroNames.json", "downrank/spells.json", "downrank/classic/ranks.json", "icons/wowIcons.json", "talents/warlock.json", "talents/classic/warlock.json", "character/recipeColors.json", "character/reputationGroups.json", "items/itemIndex.json", "items/otherItems.json", "items/classic/randomSuffixItems.json", "items/pages/00.json", "items/pages/63.json", "items/pages/classic/00.json", "items/pages/classic/63.json", "items/pages/classic/unseen.json", "professions/writs/writs.json", "professions/crates/crates.json", "library/library.json", "rares/rares.json", "rares/classic/rareSpawns.json", "quests/questIndex.json", "quests/questSeen.json", "quests/questRewardItems.json", "quests/classic/00.json", "quests/classic/63.json", "worldMap/zones.json", "worldMap/classic/classicDungeons.json", "worldMap/foreverDungeons.json", "worldMap/classic/classicInteriors.json", "worldMap/travel.json", "dungeons/classic/bossLoot.json", "dungeons/lootItems.json", "dungeons/dungeonFacts.json", "dungeons/classic/entryRequirements.json", "dungeons/classic/dungeonQuests.json", "dungeons/dungeonQuestsSeen.json", "dungeons/foreverDungeonQuests.json", "professions/crafting/tailoring.json", "professions/crafting/classic/sources.json", "professions/crafting/classic/trainerSkills.json", "character/recipeSpells.json", "food/foods.json", "food/consumables.json", "food/classic/recipeSources.json", "food/classic/trainerSkills.json", "items/items.json", "gear/gearFacts.json", "gear/classic/gearSources.json", "vendors/vendorItems.json", "vendors/classic/vendorSources.json", "reputation/reputationRewards.json", "reputation/classic/reputationRewardSources.json", "worldMap/classic/classicServices.json", "worldMap/classic/classicRankTrainers.json", "professions/crafting/classic/trainerNpcSpells.json", "gold/classic/goldFarms.json", "legacy/legacy.json", "verification/items.json", "preBis/foreverQuests.json", "worldMap/classic/classicQuests.json", "advisor/valuableSpells.json", "farm/classic/farmDrops.json", "worldMap/mapMasks.json", "worldMap/areas.json", "worldMap/classic/classicCreatures.json", "guild/talentTrees.json", "guild/enchantAppliers.json", "guild/resistFights.json", "advisor/cooldownCrafts.json", "advisor/questRewards.json", "advisor/professionRecipes.json", "lootAddon/itemEffects.json", "raidPrep/raidPrep.json", "raidPrep/classic/sources.json", "verification/raidPrepItems.json"];
    expect(NAMES).toEqual(expect.arrayContaining(read));
  });

  it("has every class's talent files for the calculator, from the character sheet's loader, and loads no more", () => {
    const talentFiles = NAMES.filter((name) => name.startsWith("talents/") && name.endsWith(".json"));
    expect(talentFiles).toHaveLength(2 * WOW_CLASSES.length);
    expect(talentFiles).toEqual(expect.arrayContaining(WOW_CLASSES.flatMap(({ id }) => [`talents/${id}.json`, `talents/classic/${id}.json`])));
  });

  it("leaves out the item lists no screen reads", () => {
    const unread = ["lootAddon/creatureTypeShare.json"];
    expect(NAMES.filter((name) => unread.includes(name))).toEqual([]);
  });

  it("stays under its size ceiling", () => {
    expect(DATA.reduce((total, path) => total + statSync(path).size, 0)).toBeLessThan(DATA_CEILING_BYTES);
  });
});
