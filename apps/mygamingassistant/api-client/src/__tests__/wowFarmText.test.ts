import { describe, expect, it } from "vitest";
import { withFarmFits } from "../wow/lib/farm/withFarmFits";
import { skinningBeastNote } from "../wow/crafting/skinningBeasts";
import { SKINNING_TEXT } from "../wow/data/farm/farmConfig";
import { FARM_TEXT } from "../wow/data/farm/farmConfig";
import { farmSectionLayout } from "../wow/lib/farm/farmSectionLayout";
import {
  farmChipLabel,
  farmCraftLead,
  farmCraftMakes,
  farmCraftRecipeName,
  farmCraftRecipePrefix,
  farmFitMobs,
  farmLeftOutSummary,
  farmLikeliestText,
  farmLowerText,
  farmNeededText,
  farmNeedText,
  farmNoneFitText,
  farmRankedIntro,
  farmRecipeSkillText,
  farmSubtitle,
  farmUnplacedText,
  farmWorldText,
} from "../wow/lib/farm/farmText";
import type { FarmDrop } from "../wow/types/farm/farmDrop";
import type { FarmMaterial } from "../wow/types/farm/farmMaterial";
import type { FarmMob } from "../wow/types/farm/farmMob";
import { FARM_MOB_KIND } from "../wow/types/farm/farmMobKind";
import type { DropMob, ItemSources } from "../wow/types/recipeSources";
import { FACTION } from "../wow/types/worldMap";

const mob = (patch: Partial<FarmMob>): FarmMob => ({ name: "Defias Thug", minLevel: 5, maxLevel: 7, chance: 20, spot: null, kind: FARM_MOB_KIND.farm, spawns: 4, ...patch });
const drop = (patch: Partial<FarmDrop>): FarmDrop => ({ mobs: [], lower: 0, outlier: false, others: [], otherCounts: {}, unplaced: 0, instance: [], instanceMore: 0, world: null, ...patch });
const noSources: ItemSources = { vendors: [], quests: [], fishing: [], containers: [], containerDrops: [], objectSpots: [], skinning: null, disenchant: null, drop: null } as unknown as ItemSources;
const material = (patch: Partial<FarmMaterial>): FarmMaterial => ({ id: 1, name: "Linen Cloth", need: 2, direct: true, neededFor: [], sources: noSources, drop: null, craft: null, expanded: false, loop: false, ...patch });

describe("the farm page's lines", () => {
  it("names the recipe under the title, or says what the page is for", () => {
    expect(farmSubtitle({ name: "Robe of the Void", profession: "tailoring", skill: 300 })).toBe("Robe of the Void · Tailoring 300");
    expect(farmSubtitle(null)).toBe(FARM_TEXT.subtitleNone);
    expect(farmRecipeSkillText({ profession: "tailoring", skill: 300 })).toBe("Tailoring 300");
  });

  it("counts what a craft needs, with a thousands mark", () => {
    expect(farmNeedText(1200)).toBe("Need 1,200");
    expect(farmChipLabel({ name: "Rune Thread", need: 2 })).toBe("Rune Thread ×2");
  });

  it("says what a crafted material is needed for, and 'also' when the recipe asks for it itself", () => {
    expect(farmNeededText({ neededFor: [], direct: true })).toBe("");
    expect(farmNeededText({ neededFor: ["Bolt of Runecloth"], direct: false })).toBe("Needed for Bolt of Runecloth");
    expect(farmNeededText({ neededFor: ["Bolt", "Robe"], direct: true })).toBe("Also needed for Bolt and Robe");
  });

  it("says who makes it, and how many a craft gives", () => {
    expect(farmCraftLead({ own: true, profession: "Tailoring" })).toBe("You can make it yourself");
    expect(farmCraftLead({ own: false, profession: "Alchemy" })).toBe("Alchemy makes it");
    expect(farmCraftLead({ own: false, profession: "" })).toBe("It can be crafted");
    expect(farmCraftMakes({ count: 1 })).toBe("");
    expect(farmCraftMakes({ count: 3 })).toBe(" (makes 3)");
  });

  it("names a recipe of its own only when it isn't the material's", () => {
    const dye = material({ name: "Viridian Dye" });
    expect(farmCraftRecipeName(dye, { recipe: "" })).toBe("");
    expect(farmCraftRecipeName(dye, { recipe: "Viridian Dye" })).toBe("");
    expect(farmCraftRecipeName(dye, { recipe: "Transmute: Air to Fire" })).toBe("Transmute: Air to Fire");
    expect(farmCraftRecipePrefix(dye, { recipe: "Transmute: Air to Fire" })).toBe("Transmute: Air to Fire: ");
    expect(farmCraftRecipePrefix(dye, { recipe: "" })).toBe("");
  });
});

describe("the mobs", () => {
  const low = mob({ name: "Low", maxLevel: 10 });
  const high = mob({ name: "High", maxLevel: 40 });

  it("leaves out the mobs too high only when asked, and only with a level", () => {
    expect(farmFitMobs([low, high], 10, false)).toEqual([low, high]);
    expect(farmFitMobs([low, high], null, true)).toEqual([low, high]);
    expect(farmFitMobs([low, high], 10, true)).toEqual([low]);
  });

  it("names the level the first mob opens up at when none fits", () => {
    expect(farmNoneFitText(drop({ mobs: [high, mob({ maxLevel: 50 })] }), 10)).toBe("You can't farm any of these at level 10 yet. The first one opens up at level 36.");
  });

  it("says how many kills the first takes and how many more drop it", () => {
    expect(farmRankedIntro(20, { chance: 10 })).toBe(`${FARM_TEXT.mobsOrder} At 10%, 20 takes about 200 kills of the first one, or fewer when one kill gives more than one.`);
    expect(farmLowerText(1)).toBe("1 more mob drops it at a lower chance.");
    expect(farmLowerText(5)).toBe("5 more mobs drop it at lower chances.");
  });

  it("says the likeliest few when more are left out than are listed", () => {
    expect(farmLikeliestText(drop({ others: [mob({})], otherCounts: { elite: 3 } }))).toBe("The likeliest 1:");
    expect(farmLikeliestText(drop({ others: [mob({}), mob({})], otherCounts: { elite: 2 } }))).toBe("");
    expect(farmLikeliestText(drop({ others: [], otherCounts: { elite: 2 } }))).toBe("");
  });

  it("sums what is left out, by reason, with the dungeons and raids", () => {
    expect(farmLeftOutSummary(drop({ otherCounts: { elite: 3, rare: 2 }, instanceMore: 4 }))).toBe("3 elite, 2 rare, 4 in dungeons and raids");
    expect(farmLeftOutSummary(drop({}))).toBe("");
  });

  it("counts the mobs with no spawn and the world-drop levels", () => {
    expect(farmUnplacedText(0)).toBe("");
    expect(farmUnplacedText(1)).toBe("1 summoned, scripted or event mob with no fixed spawn can also drop it.");
    expect(farmUnplacedText(3)).toBe("3 summoned, scripted or event mobs with no fixed spawn can also drop it.");
    expect(farmWorldText(null)).toBe("");
    expect(farmWorldText([10, 20])).toMatch(/^It's also in shared world-drop loot on mobs .*10.*20.*The chances above already count that\.$/);
  });
});

describe("a material's section", () => {
  it("lists the ranked mobs first for a drop", () => {
    const farmed = material({ drop: drop({ mobs: [mob({ chance: 30 })] }) });
    const layout = farmSectionLayout(farmed, FACTION.alliance);
    expect(layout).toMatchObject({ method: "drops", hasRanked: true, mobsFirst: true, mobsAside: false, othersOpen: false });
  });

  it("opens the left-out mobs when nothing else is on the page", () => {
    expect(farmSectionLayout(material({ drop: drop({ others: [mob({})], otherCounts: { elite: 1 } }) }), FACTION.alliance)).toMatchObject({ hasRanked: false, hasOtherSources: false, othersOpen: true });
  });

  it("folds the mobs of a crafted material away", () => {
    const made = material({ expanded: true, craft: { profession: "Alchemy", recipe: "", reagents: [], count: 1, own: false }, drop: drop({ mobs: [mob({})] }) });
    expect(farmSectionLayout(made, FACTION.alliance)).toMatchObject({ method: "make", mobsAside: true, mobsFirst: false });
  });
});

describe("the fits switch in the address", () => {
  it("sets and clears its key and leaves the others alone", () => {
    const on = withFarmFits(new URLSearchParams("r=tailoring%3A1"), true);
    expect(on.get("fit")).toBe("1");
    expect(on.get("r")).toBe("tailoring:1");
    expect(withFarmFits(on, false).toString()).toBe("r=tailoring%3A1");
  });
});

describe("the beasts to skin", () => {
  const beast = (patch: Partial<DropMob>): DropMob => ({ name: "Wolf", minLevel: 5, maxLevel: 7, chance: 50, spot: null, ...patch }) as DropMob;

  it("says too high for the level, and nothing when it fits or no level is set", () => {
    expect(skinningBeastNote(beast({ maxLevel: 40 }), 10)).toBe("Too high for level 10");
    expect(skinningBeastNote(beast({ maxLevel: 7 }), 10)).toBe("");
    expect(skinningBeastNote(beast({ maxLevel: 40 }), null)).toBe("");
  });

  it("words the list's hint and its button", () => {
    expect(SKINNING_TEXT.showMore(3)).toBe("Show 3 more places to skin");
  });
});
