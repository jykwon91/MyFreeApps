import { describe, expect, it } from "vitest";
import { herbGoldVerdictGroups, herbGoldVerdictLine } from "../wow/data/gold/herbGoldCopy";
import { GOLD_COPY, goldSubtitle } from "../wow/data/gold/goldPageCopy";
import { groupStrongParts } from "../wow/lib/gold/groupStrongParts";
import { goldLinkText } from "../wow/gathering/goldLinkText";
import { GOLD_DATA_STATUS } from "../wow/data/gold/goldTips";
import { LEVELS_ABOVE, LEVELS_BELOW, type GoldFarm } from "../wow/gold/goldFarms";
import { farmPlaceLine, farmRate } from "../wow/lib/gold/farmCardText";
import { farmLines } from "../wow/lib/gold/farmLines";
import { herbFootnote, herbPriceTexts, herbSkillStatus, herbSpotLine } from "../wow/lib/gold/herbRowText";
import type { AuctionPrices } from "../wow/types/auctionPrices";

const FARM: GoldFarm = {
  npcId: 1,
  name: "Dunemaul Ogre",
  minLevel: 44,
  maxLevel: 46,
  type: "Humanoid",
  zoneId: 440,
  zone: "Tanaris",
  subzone: "Dunemaul Compound",
  x: 41.6,
  y: 56.4,
  pack: 6,
  respawnSec: 300,
  coin: 0,
  vendor: 1_200,
  killsPerHour: 60,
  cloth: "Mageweave Cloth",
  clothId: 4338,
  clothPerKill: 0.2,
  greensPerKill: 0.02,
  bluesPerKill: 0,
  recipesPerKill: 0,
  skin: "Medium Leather",
  skinVendor: 150,
  skinId: 2319,
  clothVendor: 250,
};
const PRICES = { faction: "alliance", byId: new Map(), byName: new Map() } as unknown as AuctionPrices;
const text = (line: ReturnType<typeof farmLines>[number]) => line.parts.map((part) => (part.kind === "text" ? part.text : part.kind === "item" ? part.item.name : "<auction>")).join("");

describe("a farm card's lines", () => {
  it("reads as the website's card: each kill, cloth, skinnable, the green, then the camp", () => {
    const lines = farmLines(FARM, false, null);
    expect(lines.map((line) => line.id)).toEqual(["kill", "cloth", "skinnable", "greens", "pack"]);
    expect(text(lines[0])).toBe("Each kill: 12s of loot to vendor (it drops no coin)");
    expect(text(lines[1])).toBe("About 12 Mageweave Cloth an hour — keep it, players pay more than a vendor");
    expect(text(lines[2])).toBe("Skinnable: Medium Leather, another 90s an hour at a vendor");
    expect(text(lines[3])).toBe("Green or better item: about 1 every 50 kills");
    expect(lines[4]).toMatchObject({ muted: true });
    expect(text(lines[4])).toBe("6 of them close together, back 5 min after a kill — about 60 kills an hour");
  });

  it("swaps Skinnable for the skins you take, and adds the auction value once prices are in", () => {
    const lines = farmLines(FARM, true, PRICES);
    expect(lines.map((line) => line.id)).toEqual(["kill", "skin", "cloth", "greens", "pack"]);
    expect(text(lines[0])).toBe("Each kill: 12s of loot to vendor + 1s 50c of Medium Leather (it drops no coin)");
    expect(lines[1].parts[lines[1].parts.length - 1]).toEqual({ kind: "auction", copper: undefined });
    expect(lines[2].parts[lines[2].parts.length - 1]).toEqual({ kind: "auction", copper: undefined });
  });

  it("gives each line its own id, and puts each item in as an item part so a screen can draw its icon", () => {
    for (const skinning of [false, true]) {
      const lines = farmLines(FARM, skinning, null);
      expect(new Set(lines.map((line) => line.id)).size).toBe(lines.length);
      const items = lines.flatMap((line) => line.parts.filter((part) => part.kind === "item"));
      expect(items.map((part) => part.kind === "item" && part.item.id)).toContain(FARM.clothId);
    }
  });
});

describe("a farm card's figures", () => {
  it("names the place with its coordinates and the level", () => {
    expect(farmPlaceLine(FARM)).toBe("level 44–46 Humanoid · Tanaris — Dunemaul Compound (42, 56)");
  });

  it("says what an hour is worth at vendor prices, or at auction prices with the vendor figure", () => {
    expect(farmRate(FARM, false, null)).toEqual({ headline: "7g 20s an hour", basis: "at vendor prices" });
    expect(farmRate(FARM, false, PRICES).basis).toMatch(/^at auction prices · .* if you vendor it all$/);
  });
});

describe("the herb rows' words", () => {
  const spot = { zoneId: 17, zoneName: "Stranglethorn Vale", subzone: "Ziata'jai Ruins", x: 40.4, y: 60.2 };
  it("gives the spot, with the zone's levels when known", () => {
    expect(herbSpotLine({ spot, count: 38, levels: null } as never)).toBe("Most near Ziata'jai Ruins, Stranglethorn Vale (40, 60) — 38 spawn points in the zone.");
    expect(herbSpotLine({ spot, count: 38, levels: [30, 40] } as never)).toMatch(/, zone level 30–40\.$/);
  });

  it("has no price for a herb nobody is selling, and the units for sale and cheapest listing otherwise", () => {
    expect(herbPriceTexts({ copper: undefined, forSale: null, cheapest: undefined })).toBeNull();
    expect(herbPriceTexts({ copper: 60_000, forSale: 12, cheapest: 50_000 })).toEqual({ each: "~6g each", where: "at the auction house, 12 for sale", cheapest: "Cheapest listing ~5g" });
    expect(herbPriceTexts({ copper: 60_000, forSale: null, cheapest: undefined })).toMatchObject({ where: "at the auction house", cheapest: null });
  });

  it("says what to type, then which herbs open at the skill", () => {
    expect(herbSkillStatus(null)).toBe("Type your Herbalism skill to see which herbs you can pick.");
    expect(herbSkillStatus(200)).toBe("Herbs that open at Herbalism 200 or less.");
  });

  it("names what is left out, the Black Lotus once you are near it, and zones above your level only with a level set", () => {
    expect(herbFootnote(100, null)).toBe("Forever's new herbs and zones aren't known yet, so they aren't listed. The other faction's ground is left out.");
    expect(herbFootnote(225, 40)).toBe(
      "Forever's new herbs and zones aren't known yet, so they aren't listed. Black Lotus is a rare spawn, not a farm. The other faction's ground and zones above your level is left out.",
    );
  });
});

describe("the page's copy", () => {
  it("says which mobs it lists from the level", () => {
    expect(GOLD_COPY.farm.range(45)).toBe(`Mobs from level ${45 - LEVELS_BELOW} to ${45 + LEVELS_ABOVE}.`);
    expect(GOLD_COPY.farm.range(1)).toBe(`Mobs from level 1 to ${1 + LEVELS_ABOVE}.`);
  });

  it("titles the plan and its fold by the level band", () => {
    expect(GOLD_COPY.plan.title("Levels 40–60")).toBe("Your plan for levels 40–60");
    expect(GOLD_COPY.plan.more(5, "Levels 40–60")).toBe("5 more for levels 40–60");
  });

  it("gives the page's subtitle and the gathering guide's link", () => {
    expect(goldSubtitle()).toBe(`${GOLD_DATA_STATUS.summary} · checked ${GOLD_DATA_STATUS.checkedOn}`);
    expect(goldLinkText("Herb")).toBe("Best herbs to sell for gold");
    expect(goldLinkText("Ore")).toBe("Best ores to sell for gold");
  });
});

describe("the herb verdict, as sentences with the herbs they name", () => {
  const summaries = [
    { look: [], skip: [] },
    { look: [], skip: ["Bruiseweed", "Briarthorn"] },
    { look: ["Kingsblood"], skip: [] },
    { look: ["Kingsblood", "Liferoot"], skip: ["Bruiseweed"] },
  ];

  it("reads as the one line the website shows", () => {
    expect(summaries.map(herbGoldVerdictLine)).toEqual([
      null,
      "Nothing here sells for enough to be worth farming: Bruiseweed, Briarthorn sell cheap.",
      "Look for: Kingsblood.",
      "Look for: Kingsblood, Liferoot. Skip: Bruiseweed (sell cheap).",
    ]);
  });

  it("names each herb once, in the order it was ranked", () => {
    const groups = herbGoldVerdictGroups(summaries[3]);
    expect(groups.map((group) => group.herbs)).toEqual([["Kingsblood", "Liferoot"], ["Bruiseweed"]]);
    expect(herbGoldVerdictGroups(summaries[0])).toEqual([]);
  });
});

describe("a farm line's stressed run", () => {
  it("is cut as one group, number and item together, between the plain words", () => {
    const item = { kind: "item", item: { id: 1, name: "Linen Cloth" }, strong: true } as const;
    const groups = groupStrongParts([{ kind: "text", text: "About " }, { kind: "text", text: "26 ", strong: true }, item, { kind: "text", text: " an hour" }, { kind: "auction", copper: 5 }]);
    expect(groups.map((group) => [group.isStrong, group.parts.length])).toEqual([[false, 1], [true, 2], [false, 2]]);
  });
});
