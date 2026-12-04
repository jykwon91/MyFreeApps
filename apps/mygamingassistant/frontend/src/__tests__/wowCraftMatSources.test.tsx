import { describe, expect, it } from "vitest";
import { fireEvent, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import FoodSourceList from "@/games/wow-forever/components/food/detail/FoodSourceList";
import CraftMatSources from "@/games/wow-forever/components/crafting/CraftMatSources";
import CraftSkinningList from "@/games/wow-forever/components/crafting/CraftSkinningList";
import sourcesJson from "@mygamingassistant/api-client/wow/data/professions/crafting/classic/sources.json";
import tailoringJson from "@mygamingassistant/api-client/wow/data/professions/crafting/tailoring.json";
import enchantingJson from "@mygamingassistant/api-client/wow/data/professions/crafting/enchanting.json";
import alchemyJson from "@mygamingassistant/api-client/wow/data/professions/crafting/alchemy.json";
import blacksmithingJson from "@mygamingassistant/api-client/wow/data/professions/crafting/blacksmithing.json";
import leatherworkingJson from "@mygamingassistant/api-client/wow/data/professions/crafting/leatherworking.json";
import engineeringJson from "@mygamingassistant/api-client/wow/data/professions/crafting/engineering.json";
import firstaidJson from "@mygamingassistant/api-client/wow/data/professions/crafting/firstaid.json";
import trainerSkillsJson from "@mygamingassistant/api-client/wow/data/professions/crafting/classic/trainerSkills.json";
import { resolveRoute } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import { describeDisenchant, describeSkinning, isGathered, matSummary, soldToYou } from "@mygamingassistant/api-client/wow/crafting/matSources";
import { shoppingList, shoppingListText } from "@mygamingassistant/api-client/wow/crafting/shoppingList";
import { CRAFTING_ROUTES } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftingRoutes";
import { createSourceLookup, type RawSourcesFile } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import type { VendorPlace } from "@mygamingassistant/api-client/wow/types/recipeVendors/vendorPlace";
import {
  canFarm,
  describeCommonDrop,
  describeMob,
  isFarmMob,
  farmSpots,
  hasSources,
  isCommonDrop,
  isHostileGround,
  isRareDrop,
  mobsForLevel,
  rankObjectSpots,
  stockLabel,
} from "@mygamingassistant/api-client/wow/food/recipeSources";
import { FACTION, TERRITORY } from "@mygamingassistant/api-client/wow/types/worldMap";
import { COOKING_ROUTE } from "@mygamingassistant/api-client/wow/data/professions/cooking";
import { FOOD_SOURCES } from "@mygamingassistant/api-client/wow/data/food/recipeSourceData";
import type { CraftingFile, CraftingProfession, TrainerSkills } from "@mygamingassistant/api-client/wow/types/crafting";
import CraftMakeLines from "@/games/wow-forever/components/crafting/CraftMakeLines";
import { iconSources, itemIconFile } from "./wowIconFiles";

const SOURCES = createSourceLookup(sourcesJson as unknown as RawSourcesFile);
const NO_VENDOR_PLACE: VendorPlace = { faction: FACTION.alliance, here: null, zoneById: new Map() };
const FILES: Record<CraftingProfession, CraftingFile> = {
  tailoring: tailoringJson as unknown as CraftingFile,
  enchanting: enchantingJson as unknown as CraftingFile,
  alchemy: alchemyJson as unknown as CraftingFile,
  blacksmithing: blacksmithingJson as unknown as CraftingFile,
  leatherworking: leatherworkingJson as unknown as CraftingFile,
  engineering: engineeringJson as unknown as CraftingFile,
  firstaid: firstaidJson as unknown as CraftingFile,
};
const TRAINER_SKILLS = trainerSkillsJson as unknown as Record<CraftingProfession, TrainerSkills>;

const LINEN_CLOTH = 2589;
const COARSE_THREAD = 2320;
const STRANGE_DUST = 10940;
const SOUL_DUST = 11083;
const LESSER_MAGIC_ESSENCE = 10938;
const LARGE_GLIMMERING_SHARD = 11084;
const RUGGED_LEATHER = 8170;
const WOOL_CLOTH = 2592;
const COPPER_ROD = 6217;
const SPIDERS_SILK = 3182;
const SILK_CLOTH = 4306;
const STRANGLETHORN = 1434;
// Linen, Wool, Silk, Mageweave, Runecloth.
const CLOTH = [LINEN_CLOTH, WOOL_CLOTH, 4306, 4338, 14047];

function routeEntries(profession: CraftingProfession) {
  const file = FILES[profession];
  return resolveRoute(CRAFTING_ROUTES[profession], new Map(file.recipes.map((r) => [r.spell, r])), TRAINER_SKILLS[profession]);
}

const gathered = (id: number) => isGathered(SOURCES.reagent(id));

function summary(itemId: number, madeBy: string | null = null, level: number | null = null): string {
  return matSummary({ sources: SOURCES.reagent(itemId), madeBy }, { faction: FACTION.alliance, zoneId: null, level });
}

describe("crafting material sources", () => {
  it("sends you to the herbs on your own side, with the Herbalism skill they take", () => {
    const PEACEBLOOM = 2447;
    const spots = SOURCES.reagent(PEACEBLOOM).objectSpots;
    expect(spots.every((o) => o.gather?.skill === "herbalism" && o.gather.level === 1)).toBe(true);
    const alliance = rankObjectSpots(spots, FACTION.alliance, null)[0];
    const horde = rankObjectSpots(spots, FACTION.horde, null)[0];
    expect(alliance.spot.territory).toBe(TERRITORY.alliance);
    expect(horde.spot.territory).toBe(TERRITORY.horde);
    expect(summary(PEACEBLOOM).startsWith(`Herbalism (skill 1): Peacebloom, ${alliance.spot.zoneName}`)).toBe(true);
  });

  it("leaves clams and crates without a gathering skill", () => {
    expect(FOOD_SOURCES.reagent(4655).objectSpots.every((o) => o.gather === null)).toBe(true);
  });

  it("names a farm spot for cloth on your own side, not just a level band", () => {
    const drop = SOURCES.reagent(LINEN_CLOTH).drop!;
    expect(isCommonDrop(drop)).toBe(true);
    expect(describeCommonDrop(drop)).toMatch(/^\d+ kinds of mobs drop it, level \d+–\d+\. The best one to farm in each zone:$/);
    const alliance = farmSpots(drop, FACTION.alliance, null)[0];
    const horde = farmSpots(drop, FACTION.horde, null)[0];
    expect(alliance.spot?.territory).toBe(TERRITORY.alliance);
    expect(horde.spot?.territory).toBe(TERRITORY.horde);
    expect(summary(LINEN_CLOTH)).toBe(
      `Drops from ${alliance.name}, level ${alliance.minLevel}–${alliance.maxLevel}, ${alliance.spot?.zoneName}`,
    );
  });

  it("puts your zone's farm spot first and the other faction's zones last", () => {
    const drop = SOURCES.reagent(WOOL_CLOTH).drop!;
    const spots = farmSpots(drop, FACTION.alliance, null);
    const hostile = spots.map((m) => isHostileGround(m.spot!, FACTION.alliance));
    expect(hostile.indexOf(true)).toBeGreaterThan(0);
    expect(hostile.slice(hostile.indexOf(true)).every(Boolean)).toBe(true);
    const ashenvale = spots.find((m) => m.spot?.zoneName === "Ashenvale")!;
    expect(farmSpots(drop, FACTION.alliance, ashenvale.spot!.zoneId)[0]).toBe(ashenvale);
  });

  it("with a level, puts the cloth spots you can farm first, even when your zone's is too high", () => {
    const drop = SOURCES.reagent(SILK_CLOTH).drop!;
    const spots = farmSpots(drop, FACTION.alliance, STRANGLETHORN, 30);
    const firstTooHigh = spots.findIndex((m) => !canFarm(m, 30));
    expect(firstTooHigh).toBeGreaterThan(0);
    expect(spots.slice(firstTooHigh).every((m) => !canFarm(m, 30))).toBe(true);
    expect(summary(SILK_CLOTH, null, 30)).toContain(`Drops from ${spots[0].name}, level ${spots[0].minLevel}–${spots[0].maxLevel}`);
    // Without a level, home comes first whatever its level.
    expect(farmSpots(drop, FACTION.alliance, STRANGLETHORN)[0].spot?.zoneId).toBe(STRANGLETHORN);
    expect(spots[firstTooHigh - 1].maxLevel).toBeLessThanOrEqual(34);
  });

  it("with no cloth spot low enough, lists them lowest level first", () => {
    const spots = farmSpots(SOURCES.reagent(SILK_CLOTH).drop!, FACTION.alliance, STRANGLETHORN, 20);
    expect(spots.every((m) => !canFarm(m, 20))).toBe(true);
    expect(spots.map((m) => m.minLevel)).toEqual([...spots.map((m) => m.minLevel)].sort((x, y) => x - y));
  });

  it("marks the cloth spots too high for your level", () => {
    const { getByRole, getAllByText } = render(
      <MemoryRouter>
        <FoodSourceList sources={SOURCES.reagent(SILK_CLOTH)} faction={FACTION.alliance} zoneId={STRANGLETHORN} level={30} />
      </MemoryRouter>,
    );
    const list = getByRole("list", { name: "Where to farm it" });
    expect(list.querySelector("li")!.textContent).not.toContain("Too high");
    fireEvent.click(getByRole("button", { name: /^Show \d+ more farm spots$/ }));
    expect(getAllByText(/Too high for level 30/).length).toBeGreaterThan(0);
  });

  it("gives every cloth-like drop a farm spot, and each cloth several with a place and coordinates", () => {
    for (const lookup of [SOURCES, FOOD_SOURCES]) {
      for (const id of Object.keys(sourcesJson.reagents)) {
        const drop = lookup.reagent(Number(id)).drop;
        if (!drop || isRareDrop(drop) || !isCommonDrop(drop)) continue;
        expect(drop.mobs.length, id).toBeGreaterThanOrEqual(CLOTH.includes(Number(id)) ? 5 : 1);
        for (const m of drop.mobs) expect(m.spot?.zoneName, `${id} ${m.name}`).toBeTruthy();
      }
    }
  });

  it("lists the cloth farm spots with directions, warning about the other faction's ground", () => {
    const { container, getByRole } = render(
      <MemoryRouter>
        <FoodSourceList sources={SOURCES.reagent(WOOL_CLOTH)} faction={FACTION.alliance} zoneId={null} level={null} preferEasySources />
      </MemoryRouter>,
    );
    const list = getByRole("list", { name: "Where to farm it" });
    expect(list.querySelectorAll("li").length).toBe(5);
    expect(list.querySelectorAll("a").length).toBe(5);
    expect(container.textContent).not.toContain("Horde territory");
    fireEvent.click(getByRole("button", { name: /^Show \d+ more farm spots$/ }));
    expect(list.querySelectorAll("li").length).toBe(SOURCES.reagent(WOOL_CLOTH).drop!.mobs.length);
    expect(container.textContent).toContain("Thistlefur Village, Ashenvale");
    expect(container.textContent).toContain("Horde territory");
  });

  it("says vendor goods are sold in most towns", () => {
    expect(summary(COARSE_THREAD)).toBe("Sold in most towns");
  });

  it("tells you which greens to disenchant for dusts and essences", () => {
    const soul = SOURCES.reagent(SOUL_DUST).disenchant!;
    expect(soul).toMatchObject({ minLevel: 21, maxLevel: 30, mostlyFrom: "armor" });
    expect(describeDisenchant(soul)).toBe("Disenchant green armor for level 21–30 (about 75% each).");
    expect(summary(SOUL_DUST)).toBe("Disenchant level 21–30 green armor");
    expect(SOURCES.reagent(LESSER_MAGIC_ESSENCE).disenchant?.mostlyFrom).toBe("weapon");
  });

  it("points shards at blue items, which always give one", () => {
    const shard = SOURCES.reagent(LARGE_GLIMMERING_SHARD).disenchant!;
    expect(shard.fromBlue).toBe(true);
    expect(describeDisenchant(shard)).toMatch(/^Disenchant blue items for level 21–25 — every one gives a shard/);
  });

  it("puts a limited-stock vendor after disenchanting", () => {
    expect(summary(STRANGE_DUST)).toMatch(/^Disenchant level 5–20 green armor · Sold .*\(limited, 4 at a time\)$/);
  });

  it("says how many a limited vendor holds and how often it restocks", () => {
    const tilli = SOURCES.reagent(LESSER_MAGIC_ESSENCE).vendors.find((v) => v.name === "Tilli Thistlefuzz")!;
    expect(tilli).toMatchObject({ limited: true, stock: 2, restockMinutes: 120 });
    expect(stockLabel(tilli)).toBe("2 at a time · restocks about every 2 hours");
    const { container } = render(
      <MemoryRouter>
        <FoodSourceList sources={SOURCES.reagent(LESSER_MAGIC_ESSENCE)} faction={FACTION.alliance} zoneId={null} level={null} />
      </MemoryRouter>,
    );
    expect(container.textContent).toContain("Limited: 2 at a time · restocks about every 2 hours");
    expect(container.textContent).toContain("shared with every player on your realm");
  });

  it("says where to skin leather, but not sheep for Wool Cloth", () => {
    const skin = SOURCES.reagent(RUGGED_LEATHER).skinning!;
    expect(describeSkinning(skin)).toMatch(/^Skin beasts level \d+–\d+ — most in /);
    expect(summary(RUGGED_LEATHER, "Leatherworking")).toMatch(/^Skin beasts level \d+–\d+ · Made by Leatherworking$/);
    expect(SOURCES.reagent(WOOL_CLOTH).skinning).toBeNull();
  });

  it("buys a rod a vendor sells, even though Blacksmithing can make it", () => {
    expect(soldToYou(SOURCES.reagent(COPPER_ROD), FACTION.alliance)).toBe(true);
  });

  it("knows where every material of the routes comes from, apart from items new in Forever", () => {
    for (const [profession, label] of [["tailoring", "Tailoring"], ["enchanting", "Enchanting"], ["leatherworking", "Leatherworking"]] as const) {
      const unknown = shoppingList(routeEntries(profession), null, FILES[profession], label, gathered)
        .buy.filter((l) => !l.madeBy && l.id < 100_000 && !hasSources(SOURCES.reagent(l.id)))
        .map((l) => l.name);
      expect(unknown, profession).toEqual([]);
    }
  });

  it("names the lowest-level mob that drops a meat, with its level", () => {
    const wolves = FOOD_SOURCES.reagent(2672).drop!.mobs;
    const lowest = Math.min(...wolves.map((m) => m.minLevel));
    const line = matSummary({ sources: FOOD_SOURCES.reagent(2672), madeBy: null }, { faction: FACTION.alliance, zoneId: null, level: null }, 1);
    expect(line).toMatch(new RegExp(`^Drops from .+, level ${lowest}(–[0-9]+)?$`));
  });

  it("names every Cooking route material with an item that has known sources", () => {
    for (const step of COOKING_ROUTE) {
      if (step.kind !== "craft") continue;
      const text = typeof step.materials === "string" ? step.materials : Object.values(step.materials).join(" ");
      expect(step.mats?.length, step.name).toBeGreaterThan(0);
      for (const m of step.mats ?? []) {
        expect(text, step.name).toContain(m.name);
        expect(hasSources(FOOD_SOURCES.reagent(m.id)), m.name).toBe(true);
      }
    }
  });

  it("copies the list with where to get each item", () => {
    const file = FILES.tailoring;
    const entries = resolveRoute(CRAFTING_ROUTES.tailoring, new Map(file.recipes.map((r) => [r.spell, r])), TRAINER_SKILLS.tailoring);
    const list = shoppingList(entries, null, file, "Tailoring");
    const text = shoppingListText(list, (l) => summary(l.id, l.madeBy ?? null));
    expect(text).toMatch(/^\d+x Linen Cloth — Drops from [^,]+, level \d+–\d+, /m);
    expect(text).toMatch(/^\d+x Coarse Thread — Sold in most towns$/m);
  });

  it("shows no link out when a Forever-only material has no sources", () => {
    // Frilled Lichen (249399) is a reagent in Alchemy's Cerulean Dye recipe —
    // id >= 100000, so it is new in Forever and has no source data.
    const FRILLED_LICHEN = 249399;
    const place = { sources: SOURCES, faction: FACTION.alliance, zoneId: null, level: null, vendors: NO_VENDOR_PLACE, file: FILES.alchemy };
    const { queryByRole } = render(
      <MemoryRouter>
        <CraftMatSources itemId={FRILLED_LICHEN} place={place} professionLabel="Alchemy" />
      </MemoryRouter>,
    );
    expect(queryByRole("link")).toBeNull();
  });

  it("shows no link out for a Classic material with no sources", () => {
    // 9999 is a genuinely unknown Classic item id (< 100000) with no source data.
    const UNKNOWN_CLASSIC_ITEM = 9999;
    const place = { sources: SOURCES, faction: FACTION.alliance, zoneId: null, level: null, vendors: NO_VENDOR_PLACE, file: FILES.alchemy };
    const { queryByRole } = render(
      <MemoryRouter>
        <CraftMatSources itemId={UNKNOWN_CLASSIC_ITEM} place={place} professionLabel="Alchemy" />
      </MemoryRouter>,
    );
    expect(queryByRole("link")).toBeNull();
  });

  it("lists every mob that drops Spider's Silk, each with its own chance", () => {
    const drop = SOURCES.reagent(SPIDERS_SILK).drop!;
    expect(isRareDrop(drop) || isCommonDrop(drop)).toBe(false);
    expect(drop.mobs.length).toBeGreaterThan(20);
    expect(drop.mobs.every((m) => m.chance >= 1)).toBe(true);
  });

  it("ranks the mobs you can farm at your level by drop chance, then the ones too high", () => {
    const ranked = mobsForLevel(SOURCES.reagent(SPIDERS_SILK).drop!.mobs, 20).filter((r) => isFarmMob(r.mob));
    const farmable = ranked.filter((r) => !r.tooHigh).map((r) => r.mob);
    const tooHigh = ranked.filter((r) => r.tooHigh).map((r) => r.mob);
    expect(farmable.length).toBeGreaterThan(0);
    expect(farmable.every((m) => m.maxLevel <= 24)).toBe(true);
    expect(farmable.map((m) => m.chance)).toEqual([...farmable.map((m) => m.chance)].sort((a, b) => b - a));
    expect(tooHigh.every((m) => !canFarm(m, 20))).toBe(true);
    expect(tooHigh.map((m) => m.minLevel)).toEqual([...tooHigh.map((m) => m.minLevel)].sort((a, b) => a - b));
    expect(ranked.slice(0, farmable.length).every((r) => !r.tooHigh)).toBe(true);
  });

  it("counts orange mobs, up to 4 levels above you, as farmable", () => {
    // Level 30: Plains Creeper (32–33) has the best Spider's Silk chance you can farm.
    const [best] = mobsForLevel(SOURCES.reagent(SPIDERS_SILK).drop!.mobs, 30);
    expect(best.mob.name).toBe("Plains Creeper");
    expect(best.tooHigh).toBe(false);
    expect(canFarm({ maxLevel: 34 }, 30)).toBe(true);
    expect(canFarm({ maxLevel: 35 }, 30)).toBe(false);
  });

  it("puts rares and elites last, labelled, whatever your level", () => {
    const ranked = mobsForLevel(SOURCES.reagent(SPIDERS_SILK).drop!.mobs, 24);
    const firstNotFarm = ranked.findIndex((r) => !isFarmMob(r.mob));
    expect(firstNotFarm).toBeGreaterThan(0);
    expect(ranked.slice(firstNotFarm).every((r) => !isFarmMob(r.mob))).toBe(true);
    expect(ranked.find((r) => r.mob.name === "Creepthess")?.mob.kind).toBe("rare");
    // Creepthess (24, 12.2%) beats most farmable spiders at 24 on chance alone, but there's only one.
    expect(summary(SPIDERS_SILK, null, 24)).not.toContain("Creepthess");
  });

  it("keeps the data's order when no level is set", () => {
    const mobs = SOURCES.reagent(SPIDERS_SILK).drop!.mobs;
    const inOrder = [...mobs.filter(isFarmMob), ...mobs.filter((m) => !isFarmMob(m))];
    expect(mobsForLevel(mobs, null).map((r) => r.mob)).toEqual(inOrder);
  });

  it("names the best drop chance you can farm at your level in the one-liner", () => {
    const best = mobsForLevel(SOURCES.reagent(SPIDERS_SILK).drop!.mobs, 30)[0].mob;
    expect(summary(SPIDERS_SILK, null, 30)).toBe(`Drops from ${best.name}, level ${best.minLevel}–${best.maxLevel}, ${best.chance}%`);
    // Too low to farm any of them: the lowest-level mob, as without a level.
    expect(summary(SPIDERS_SILK, null, 5)).toBe(summary(SPIDERS_SILK));
  });

  it("shows five mobs, then all of them, marking the ones too high for you", () => {
    const drop = SOURCES.reagent(SPIDERS_SILK).drop!;
    const { container, getByRole, getByText } = render(
      <MemoryRouter>
        <FoodSourceList sources={SOURCES.reagent(SPIDERS_SILK)} faction={FACTION.alliance} zoneId={null} level={20} />
      </MemoryRouter>,
    );
    expect(getByText(`Drops from ${drop.mobs.length} mobs, highest drop chance you can farm at level 20 first`)).toBeInTheDocument();
    const list = getByRole("list", { name: "Mobs that drop it" });
    expect(list.querySelectorAll("li").length).toBe(5);
    const best = mobsForLevel(drop.mobs, 20)[0].mob;
    expect(list.querySelector("li")!.textContent).toContain(describeMob(best));
    fireEvent.click(getByRole("button", { name: `Show ${drop.mobs.length - 5} more mobs` }));
    expect(list.querySelectorAll("li").length).toBe(drop.mobs.length);
    expect(container.textContent).toContain("Too high for level 20");
  });
});

const LIGHT_LEATHER = 2318;
const MEDIUM_HIDE = 4232;
const CURED_MEDIUM_HIDE = 4233;
const SALT = 4289;
const RUINED_LEATHER_SCRAPS = 2934;
// Light, Medium, Heavy, Thick, Rugged.
const LEATHER = [LIGHT_LEATHER, 2319, 4234, 4304, RUGGED_LEATHER];

describe("Leatherworking materials", () => {
  it("names beasts to skin for every leather, each with a place and coordinates", () => {
    for (const id of LEATHER) {
      const mobs = SOURCES.reagent(id).skinning!.mobs;
      expect(mobs.length, String(id)).toBeGreaterThan(0);
      for (const m of mobs) expect(m.spot?.zoneName, `${id} ${m.name}`).toBeTruthy();
    }
    const light = farmSpots(SOURCES.reagent(LIGHT_LEATHER).skinning!, FACTION.alliance, null);
    expect(light[0].spot?.territory).toBe(TERRITORY.alliance);
    expect(farmSpots(SOURCES.reagent(LIGHT_LEATHER).skinning!, FACTION.horde, null)[0].spot?.territory).toBe(TERRITORY.horde);
  });

  it("lists where to skin it with directions, then the rest on request", () => {
    const skinning = SOURCES.reagent(LIGHT_LEATHER).skinning!;
    const { getByRole } = render(
      <MemoryRouter>
        <CraftSkinningList skinning={skinning} faction={FACTION.alliance} zoneId={null} level={null} />
      </MemoryRouter>,
    );
    const list = getByRole("list", { name: "Where to skin it" });
    expect(list.querySelectorAll("li").length).toBe(4);
    const links = [...list.querySelectorAll("a")];
    expect(links.length).toBe(4);
    for (const a of links) expect(decodeURIComponent(a.getAttribute("href")!)).toMatch(/^\/wow-forever\/map\?to=pt:\d+,[\d.]+,[\d.]+&dir=1$/);
    fireEvent.click(getByRole("button", { name: /^Show \d+ more places to skin$/ }));
    expect(list.querySelectorAll("li").length).toBe(skinning.mobs.length);
  });

  it("sends you to skin leather you could also make, and to make the hides you cure", () => {
    const place = { sources: SOURCES, faction: FACTION.alliance, zoneId: null, level: null, vendors: NO_VENDOR_PLACE, file: FILES.leatherworking };
    const light = render(
      <MemoryRouter>
        <CraftMatSources itemId={LIGHT_LEATHER} place={place} professionLabel="Leatherworking" />
      </MemoryRouter>,
    );
    expect(light.getByRole("list", { name: "Where to skin it" })).toBeTruthy();
    expect(light.container.textContent).toContain("You can also make it yourself with Light Leather: 3 Ruined Leather Scraps each.");
    expect(light.container.textContent).not.toContain("ask a player with Leatherworking");
    light.unmount();
    const cured = render(
      <MemoryRouter>
        <CraftMatSources itemId={CURED_MEDIUM_HIDE} place={place} professionLabel="Leatherworking" />
      </MemoryRouter>,
    );
    expect(cured.container.textContent).toBe(
      "You make this yourself with Cured Medium Hide: 1 Medium Hide + 1 Salt each. Its materials are on the shopping list.",
    );
  });

  it("counts skinned leather to gather, and cured hides as the hide plus Salt", () => {
    const list = shoppingList(routeEntries("leatherworking"), null, FILES.leatherworking, "Leatherworking", gathered);
    const light = list.buy.find((l) => l.id === LIGHT_LEATHER);
    expect(light?.count).toBeGreaterThan(0);
    expect(light?.madeBy).toBeUndefined();
    expect(list.buy.some((l) => l.id === RUINED_LEATHER_SCRAPS)).toBe(false);
    expect(list.buy.some((l) => l.id === CURED_MEDIUM_HIDE)).toBe(false);
    const cured = list.make.find((l) => l.id === CURED_MEDIUM_HIDE);
    expect(cured?.makesFrom?.map((r) => r.id).sort()).toEqual([MEDIUM_HIDE, SALT].sort());
    expect(list.buy.find((l) => l.id === MEDIUM_HIDE)?.count).toBeGreaterThan(0);
    expect(shoppingListText(list)).not.toMatch(/\d+ ?(gold|silver|copper)\b/i);
  });
});

describe("crafting item icons", () => {
  it("puts the item's icon before each extra item to make, and before its reagents", () => {
    const lines = [{ id: SILK_CLOTH, name: "Silk Cloth", count: 2, makesFrom: [{ id: LINEN_CLOTH, name: "Linen Cloth", count: 3 }] }];
    const { container } = render(<CraftMakeLines title="Make on the way" lines={lines} />);
    const sources = iconSources(container);
    expect(sources).toHaveLength(2);
    expect(sources[0]).toContain(`/${itemIconFile(SILK_CLOTH)}.webp`);
    expect(sources[1]).toContain(`/${itemIconFile(LINEN_CLOTH)}.webp`);
  });
});
