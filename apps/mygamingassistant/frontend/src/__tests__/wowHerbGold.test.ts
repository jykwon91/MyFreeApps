import { describe, expect, it } from "vitest";
import { HERBALISM_GUIDE } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { HERBS_SHOWN, ZONE_LEVEL_SLACK } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringConfig";
import { loadGatheringData } from "@mygamingassistant/api-client/wow/gathering/loadGatheringData";
import { nodeThresholds } from "@mygamingassistant/api-client/wow/gathering/nodeColors";
import { herbGoldEmptyReason, herbGoldRows, herbGoldSummary, herbSharedZones, type HerbGoldInput } from "@mygamingassistant/api-client/wow/gold/herbGold";
import { herbSpotLabel } from "@mygamingassistant/api-client/wow/gold/herbSpotLabel";
import { hrefWithSkill } from "@mygamingassistant/api-client/wow/lib/professions/skillHref";
import { herbGoldEmptyText, herbGoldIntro, herbGoldVerdictLine } from "@mygamingassistant/api-client/wow/data/gold/herbGoldCopy";
import { HERB_VERDICT } from "@mygamingassistant/api-client/wow/types/gold/herbVerdict";
import { mapPriceList } from "@mygamingassistant/api-client/wow/prices/auctionPrices";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { ResolvedNode } from "@mygamingassistant/api-client/wow/types/gathering/resolvedNode";
import type { MobSpot, ObjectSpot } from "@mygamingassistant/api-client/wow/types/recipeSources";
import { FACTION, type Territory, type WorldZone } from "@mygamingassistant/api-client/wow/types/worldMap";
import { priceList } from "@/test/auctionPricesStub";

function place(zoneId: number, zoneName: string, territory: Territory | null): MobSpot {
  return { zoneId, zoneName, subzone: `${zoneName} camp`, x: 40, y: 60, territory };
}

const ELWYNN = place(37, "Elwynn Forest", "alliance");
const DUROTAR = place(1411, "Durotar", "horde");
const STV = place(33, "Stranglethorn Vale", "contested");
const REDRIDGE = place(49, "Redridge Mountains", "contested");

function herb(name: string, itemId: number, orange: number, spots: [MobSpot, number][], rare = false): ResolvedNode {
  const objectSpots: ObjectSpot[] = spots.map(([spot, count]) => ({ name, count, spot, gather: { skill: "herbalism", level: orange } }));
  return { node: { name, itemId, node: name, rare }, thresholds: nodeThresholds(orange), spots: objectSpots };
}

const PEACEBLOOM = herb("Peacebloom", 1, 1, [[ELWYNN, 40], [DUROTAR, 90]]);
const KINGSBLOOD = herb("Kingsblood", 2, 125, [[STV, 60], [REDRIDGE, 30]]);
const LIFEROOT = herb("Liferoot", 3, 150, [[REDRIDGE, 3], [STV, 50]]);
const BLACK_LOTUS = herb("Black Lotus", 4, 300, [[STV, 99]], true);

function zone(id: number, name: string, levels: [number, number]): WorldZone {
  return { id, name, kind: "zone", continent: 0, parent: 13, bounds: [0, 1, 0, 1], levels } as WorldZone;
}

const ZONES = new Map<number, WorldZone>([
  [37, zone(37, "Elwynn Forest", [1, 10])],
  [33, zone(33, "Stranglethorn Vale", [30, 50])],
  [49, zone(49, "Redridge Mountains", [15, 25])],
]);

function prices(rows: [number, number, string][]): AuctionPrices {
  return mapPriceList(priceList(rows));
}

function input(over: Partial<HerbGoldInput> = {}): HerbGoldInput {
  return {
    nodes: [PEACEBLOOM, KINGSBLOOD, LIFEROOT, BLACK_LOTUS],
    skill: 300,
    faction: FACTION.alliance,
    level: 60,
    zoneById: ZONES,
    prices: prices([[1, 50, "Peacebloom"], [2, 900, "Kingsblood"], [3, 400, "Liferoot"], [4, 99999, "Black Lotus"]]),
    ...over,
  };
}

describe("herbGoldRows", () => {
  it("ranks by auction price, shows the densest zone with its subzone and coordinates, and never lists a rare", () => {
    const rows = herbGoldRows(input());
    expect(rows.map((r) => r.name)).toEqual(["Kingsblood", "Liferoot", "Peacebloom"]);
    expect(rows[0]).toMatchObject({ copper: 900, count: 60 });
    expect(rows[0].spot).toMatchObject({ zoneName: "Stranglethorn Vale", subzone: "Stranglethorn Vale camp", x: 40, y: 60 });
    expect(rows[0].others).toEqual([{ spot: REDRIDGE, count: 30 }]);
    expect(herbSpotLabel(rows[0].others[0].spot)).toBe("Redridge Mountains camp, Redridge Mountains (40, 60)");
    expect(rows[0].forSale).toBe(40);
  });

  it("leaves out herbs your skill can't open", () => {
    expect(herbGoldRows(input({ skill: 100 })).map((r) => r.name)).toEqual(["Peacebloom"]);
    expect(herbGoldRows(input({ skill: null }))).toEqual([]);
  });

  it("leaves out the other faction's ground, and zones with too few spawns", () => {
    const peace = herbGoldRows(input({ skill: 1 }))[0];
    expect(peace.spot.zoneName).toBe("Elwynn Forest");
    expect(peace.others).toEqual([]);
    const horde = herbGoldRows(input({ skill: 1, faction: FACTION.horde }))[0];
    expect(horde.spot.zoneName).toBe("Durotar");
    // Liferoot's 3 Redridge spawns are too few to name, so Stranglethorn Vale is its only zone.
    const life = herbGoldRows(input()).find((r) => r.name === "Liferoot");
    expect(life?.others).toEqual([]);
  });

  it("leaves out zones whose mobs are above your level, and drops a herb that grows only in them", () => {
    const low = herbGoldRows(input({ level: 20 }));
    // Liferoot grows only in Stranglethorn Vale (Redridge has too few), so it goes; Kingsblood moves to Redridge.
    expect(low.map((r) => r.name)).toEqual(["Kingsblood", "Peacebloom"]);
    expect(low[0].spot.zoneName).toBe("Redridge Mountains");
    const kings = herbGoldRows(input({ level: 28 })).find((r) => r.name === "Kingsblood");
    expect(kings?.spot.zoneName).toBe("Stranglethorn Vale");
    expect(herbGoldRows(input({ level: 26 })).find((r) => r.name === "Kingsblood")?.spot.zoneName).toBe("Redridge Mountains");
    // No level set: nothing is left out.
    expect(herbGoldRows(input({ level: null })).map((r) => r.name)).toContain("Kingsblood");
  });

  it("puts herbs nobody is selling last, unpriced and never 0", () => {
    const rows = herbGoldRows(input({ prices: prices([[1, 50, "Peacebloom"]]) }));
    expect(rows.map((r) => r.name)).toEqual(["Peacebloom", "Kingsblood", "Liferoot"]);
    expect(rows.slice(1).map((r) => r.copper)).toEqual([undefined, undefined]);
    expect(rows.slice(1).map((r) => r.forSale)).toEqual([null, null]);
  });

  it("with no prices at all, every herb is unpriced and the busiest comes first", () => {
    const rows = herbGoldRows(input({ prices: null }));
    expect(rows.every((r) => r.copper === undefined)).toBe(true);
    expect(rows.map((r) => r.name)).toEqual(["Kingsblood", "Liferoot", "Peacebloom"]);
  });
});

describe("herb verdicts", () => {
  const verdicts = (over: Partial<HerbGoldInput>) => Object.fromEntries(herbGoldRows(input(over)).map((r) => [r.name, r.verdict]));

  it("marks herbs under half the best price cheap, and the rest worth farming", () => {
    // Peacebloom 50 and Liferoot 400 sit under the 1g floor; Kingsblood is the top.
    const p = prices([[2, 90_000, "Kingsblood"], [3, 40_000, "Liferoot"], [1, 5_000, "Peacebloom"]]);
    expect(verdicts({ prices: p })).toEqual({ Kingsblood: HERB_VERDICT.worth, Liferoot: HERB_VERDICT.cheap, Peacebloom: HERB_VERDICT.cheap });
  });

  it("calls a herb at exactly half the best price worth farming, and one copper under it cheap", () => {
    const p = prices([[2, 40_000, "Kingsblood"], [3, 20_000, "Liferoot"], [1, 19_999, "Peacebloom"]]);
    expect(verdicts({ prices: p })).toEqual({ Kingsblood: HERB_VERDICT.worth, Liferoot: HERB_VERDICT.worth, Peacebloom: HERB_VERDICT.cheap });
  });

  it("calls every herb cheap, and has nothing to look for, when even the best sells under the 1g floor", () => {
    expect(verdicts({ prices: prices([[2, 9_999, "Kingsblood"], [3, 9_000, "Liferoot"]]) }).Kingsblood).toBe(HERB_VERDICT.cheap);
    const all = herbGoldRows(input());
    expect(all.every((r) => r.verdict === HERB_VERDICT.cheap)).toBe(true);
    expect(herbGoldSummary(all).look).toEqual([]);
    expect(herbGoldVerdictLine(herbGoldSummary(all))).toBe("Nothing here sells for enough to be worth farming: Kingsblood, Liferoot, Peacebloom sell cheap.");
  });

  it("a single priced herb is worth farming when it clears the floor", () => {
    const rows = herbGoldRows(input({ nodes: [KINGSBLOOD], prices: prices([[2, 50_000, "Kingsblood"]]) }));
    expect(rows.map((r) => r.verdict)).toEqual([HERB_VERDICT.worth]);
  });

  it("leaves unpriced herbs neither recommended nor cheap, and out of the summary", () => {
    const rows = herbGoldRows(input({ prices: prices([[2, 50_000, "Kingsblood"]]) }));
    expect(rows.map((r) => r.verdict)).toEqual([HERB_VERDICT.worth, HERB_VERDICT.unpriced, HERB_VERDICT.unpriced]);
    expect(herbGoldSummary(rows)).toEqual({ look: ["Kingsblood"], skip: [] });
    expect(herbGoldVerdictLine(herbGoldSummary(rows))).toBe("Look for: Kingsblood.");
  });

  it("gives no verdict, and no summary line, when the prices failed to load", () => {
    const rows = herbGoldRows(input({ prices: null }));
    expect(rows.every((r) => r.verdict === null)).toBe(true);
    expect(herbGoldSummary(rows)).toEqual({ look: [], skip: [] });
    expect(herbGoldVerdictLine(herbGoldSummary(rows))).toBeNull();
  });

  it("writes Look for and Skip together", () => {
    const rows = herbGoldRows(input({ prices: prices([[2, 50_000, "Kingsblood"], [3, 30_000, "Liferoot"], [1, 500, "Peacebloom"]]) }));
    expect(herbGoldVerdictLine(herbGoldSummary(rows))).toBe("Look for: Kingsblood, Liferoot. Skip: Peacebloom (sell cheap).");
  });

  it("names a zone where two worth-farming herbs grow, and none for a cheap or lone herb", () => {
    // Kingsblood's densest zone and Liferoot's only zone are both Stranglethorn Vale.
    const both = herbGoldRows(input({ prices: prices([[2, 50_000, "Kingsblood"], [3, 40_000, "Liferoot"]]) }));
    expect(herbSharedZones(both)).toEqual([{ zoneId: 33, zoneName: "Stranglethorn Vale", herbs: ["Kingsblood", "Liferoot"] }]);
    const cheapSecond = herbGoldRows(input({ prices: prices([[2, 50_000, "Kingsblood"], [3, 100, "Liferoot"]]) }));
    expect(herbSharedZones(cheapSecond)).toEqual([]);
    expect(herbSharedZones(herbGoldRows(input({ prices: null })))).toEqual([]);
  });
});

describe("herbGoldEmptyReason", () => {
  it("names your level when it hides every zone, else the spawns", () => {
    const stvOnly = { nodes: [LIFEROOT], skill: 300, level: 10 };
    expect(herbGoldRows(input(stvOnly))).toEqual([]);
    expect(herbGoldEmptyReason(input(stvOnly))).toBe("level");
    expect(herbGoldEmptyReason(input({ nodes: [LIFEROOT], level: null, faction: FACTION.horde, skill: 1 }))).toBe("spawns");
    expect(herbGoldEmptyText("level", 10)).toBe('All zones for your herbs are above level 10. Raise "Your level" above to see them.');
  });
});

describe("herb gold copy and links", () => {
  it("says highest price first with prices, spawns until they load without", () => {
    expect(herbGoldIntro(true)).toContain("highest price first");
    expect(herbGoldIntro(true)).toContain(`${HERBS_SHOWN} that sell for the most`);
    expect(herbGoldIntro(false)).toContain("Ranked by spawns until prices load");
  });

  it("puts your skill before the hash of a link, and leaves it alone without one", () => {
    expect(hrefWithSkill("/wow-forever/gold#herbs", 200)).toBe("/wow-forever/gold?skill=200#herbs");
    expect(hrefWithSkill("/wow-forever/gold#herbs", null)).toBe("/wow-forever/gold#herbs");
  });
});

describe("herbGoldRows on the real Herbalism data", () => {
  it("names a subzone, coordinates and a zone Forever knows for every herb, at several skills", async () => {
    const data = await loadGatheringData(HERBALISM_GUIDE);
    for (const [skill, level] of [[75, 20], [200, 40], [300, 60]] as const) {
      const rows = herbGoldRows({ nodes: data.nodes, skill, faction: FACTION.alliance, level, zoneById: data.zoneById, prices: null });
      expect(rows.length).toBeGreaterThanOrEqual(3);
      expect(rows.length).toBeLessThanOrEqual(HERBS_SHOWN);
      for (const r of rows) {
        expect(r.spot.subzone).not.toBe("");
        expect(r.spot.territory).not.toBe("horde");
        expect(r.name).not.toBe("Black Lotus");
        if (r.levels) expect(r.levels[0]).toBeLessThanOrEqual(level + ZONE_LEVEL_SLACK);
      }
    }
  });
});
