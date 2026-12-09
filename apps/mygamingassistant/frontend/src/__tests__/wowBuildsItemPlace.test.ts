import { describe, expect, it } from "vitest";
import { itemPlace } from "@mygamingassistant/api-client/wow/lib/builds/itemPlace";
import { loadItemPage } from "@mygamingassistant/api-client/wow/lib/itemPages/itemPageLoader";
import type { PlaceSeeker } from "@mygamingassistant/api-client/wow/types/builds/placeSeeker";
import type { ItemPage } from "@mygamingassistant/api-client/wow/types/itemPages/itemPage";
import { ITEM_BIND } from "@mygamingassistant/api-client/wow/types/itemPages/itemBind";
import { ITEM_PAGE_RESULT } from "@mygamingassistant/api-client/wow/types/itemPages/itemPageResultKind";

const ROBE_OF_THE_VOID = 14153;
const SEEKER: PlaceSeeker = { faction: "A", classId: "warlock", level: 60 };

async function page(id: number): Promise<ItemPage> {
  const result = await loadItemPage(id);
  if (result.kind !== ITEM_PAGE_RESULT.found) throw new Error(`missing item ${id}`);
  return result.page;
}

/** A real page with every source swapped for the ones under test. */
async function pageWith(sources: Partial<ItemPage["sources"]["sources"]>, quests: ItemPage["sources"]["quests"] = []): Promise<ItemPage> {
  const base = await page(ROBE_OF_THE_VOID);
  const none = { ...base.sources.sources, vendors: [], drop: null, containers: [], objectSpots: [], containerDrops: [] };
  return {
    ...base,
    facts: { ...base.facts, crafted: [] },
    sources: { ...base.sources, sources: { ...none, ...sources }, quests, instanceDrops: [] },
  };
}

const quest = (title: string, minLevel: number, classes = "") => ({
  id: minLevel, title, level: minLevel, minLevel, classes, side: "N" as const, givers: [], hasPage: true, start: null,
});

describe("where to get an item", () => {
  it("never says a bind-on-pickup craft can be bought", async () => {
    const real = await page(ROBE_OF_THE_VOID);
    expect(real.facts.bind).toBe(ITEM_BIND.pickup);
    const crafted = { ...real, sources: { ...real.sources, sources: { ...real.sources.sources, vendors: [] }, quests: [], instanceDrops: [] } };
    const where = itemPlace(crafted, SEEKER);
    expect(where.kind).toBe("crafted");
    expect(where.detail).toContain("you need Tailoring");
    expect(where.detail).not.toContain("buy it");
  });

  it("says an item only the other faction sells isn't open to you", async () => {
    const vendor = { npcId: 1, name: "Horde Seller", title: "", zoneId: 1, zoneName: "Orgrimmar", subzone: "", x: 1, y: 1, faction: "H" as const, limited: false, stock: 0, restockMinutes: 0 };
    expect(itemPlace(await pageWith({ vendors: [vendor] }), SEEKER).kind).toBe("closed");
    expect(itemPlace(await pageWith({ vendors: [vendor] }), { ...SEEKER, faction: "H" }).kind).toBe("vendor");
    expect(itemPlace(await pageWith({}), SEEKER).kind).toBe("unknown");
  });

  it("picks a quest your class can take, preferring one open at your level", async () => {
    const quests = [quest("Druid only", 10, "druid"), quest("Later", 55), quest("Now", 30)];
    expect(itemPlace(await pageWith({}, quests), { ...SEEKER, level: 40 }).detail).toContain("Now");
    expect(itemPlace(await pageWith({}, quests), { ...SEEKER, level: 20 }).detail).toContain("Now");
    expect(itemPlace(await pageWith({}, [quest("Druid only", 10, "druid")]), SEEKER).kind).toBe("closed");
  });

  it("says how a quest no giver on the map offers starts (Royal Seal of Eldre'Thalas)", async () => {
    const where = itemPlace(await page(18467), SEEKER);
    expect(where).toEqual({
      kind: "quest",
      place: "Dire Maul",
      detail: "Harnessing Shadows (level 60): Starts from Harnessing Shadows, which drops inside Dire Maul",
    });
  });
});
