import { describe, expect, it } from "vitest";
import sources from "../../../api-client/src/wow/data/vendors/classic/vendorSources.json";
import items from "../../../api-client/src/wow/data/vendors/vendorItems.json";
import { VENDOR_PICKS_PER_SLOT } from "@mygamingassistant/api-client/wow/data/vendors/vendorPageConfig";
import { decodeGearData } from "@mygamingassistant/api-client/wow/gear/decodeGearData";
import { buildVendorView } from "@mygamingassistant/api-client/wow/lib/vendors/buildVendorView";
import { decodeVendors } from "@mygamingassistant/api-client/wow/lib/vendors/decodeVendors";
import type { CharacterResponse } from "@mygamingassistant/api-client/wow/types/character/characterResponse";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { ClientItemList } from "@mygamingassistant/api-client/wow/types/clientItemList";
import type { VendorItemsFile } from "@mygamingassistant/api-client/wow/types/vendors/vendorItemsFile";
import type { VendorSourcesFile } from "@mygamingassistant/api-client/wow/types/vendors/vendorSourcesFile";
import type { VendorView } from "@mygamingassistant/api-client/wow/types/vendors/vendorView";
import type { VendorViewer } from "@mygamingassistant/api-client/wow/types/vendors/vendorViewer";

const GEAR = decodeGearData(
  { clientBuild: "x", eraLeftovers: [], deprecated: [], crafted: {}, requires: {}, reputation: {}, side: {}, pvp: {}, bindOnPickup: {}, equipStats: {} },
  { dungeons: {}, raidOnly: [], pvp: [], vendorSide: {}, quests: {}, drops: {} },
);

function neck(id: number, spellDamage: number, over: Partial<ClientItem> = {}): ClientItem {
  return {
    id,
    name: `Neck ${id}`,
    quality: "rare",
    slot: "neck",
    itemType: null,
    itemLevel: 40,
    requiredLevel: 1,
    armor: null,
    weapon: null,
    stats: { spell_damage: spellDamage },
    classes: null,
    damageUnknown: false,
    spellPowerUnknown: false,
    otherEffects: 0,
    randomSuffix: false,
    ...over,
  };
}

const ITEMS_FILE: VendorItemsFile = {
  clientBuild: "x",
  standings: ["Hated", "Hostile", "Unfriendly", "Neutral", "Friendly", "Honored", "Revered", "Exalted"],
  items: {
    "1": [100, "", 0],
    "2": [200, "The League of Arathor", 6],
    "3": [300, "", 0],
    "4": [400, "", 0],
    "5": [500, "", 0],
    "6": [600, "", 0],
  },
};

const SOURCES_FILE: VendorSourcesFile = {
  zones: { "1417": "Arathi Highlands" },
  halls: [["A", "Champions' Hall", 1417, "", 1, 2]],
  npcs: {
    "10": ["Alliance Alice", "", "A", [[1417, "Refuge Pointe", 46, 45.2]]],
    "20": ["Horde Hank", "", "H", [[null, "Alterac Valley", null, null]]],
    "30": ["Neutral Ned", "Trade Goods", "N", [[1417, "", 1, 1]]],
  },
  items: {
    // 1: a gold-only neutral item; 2: a reputation item; 3: Horde only; 4: far too weak; 5: Classic asked a standing.
    "1": [[30, 0, 0, [], []]],
    "2": [[10, 0, 0, [["The League of Arathor", 4]], []]],
    "3": [[20, 0, 0, [], []]],
    "4": [[30, 0, 0, [], []]],
    "5": [[30, 1, 90, [], []]],
    // No Forever facts for 7: left out.
    "7": [[30, 0, 0, [], []]],
  },
  classicAsks: { "5": ["Stormpike Guard", 7] },
};

const DATA = decodeVendors(ITEMS_FILE, SOURCES_FILE);
const CLIENT_ITEMS = [neck(1, 30), neck(2, 40), neck(3, 40), neck(4, 5), neck(5, 25)];
const VIEWER: VendorViewer = { classId: "warlock", specId: "destruction", faction: "A", level: 40 };

interface ViewOptions {
  items?: ClientItem[];
  showAll?: boolean;
  wearing?: ClientItem;
  /** Worn pieces by slot, for more than a neck. */
  worn?: { slot: string; item_id: number; name: string; inventory_type?: string }[];
  viewer?: Partial<VendorViewer>;
  data?: typeof DATA;
}

function view(over: ViewOptions = {}): VendorView {
  const list = over.items ?? CLIENT_ITEMS;
  const pieces = over.worn ?? (over.wearing ? [{ slot: "NECK", item_id: over.wearing.id, name: over.wearing.name }] : null);
  const viewer = { ...VIEWER, ...over.viewer };
  const worn = pieces
    ? {
        character: {
          level: 40,
          class_name: viewer.classId,
          items: pieces.map((piece) => ({ weapon: null, stats: [], ...piece })),
        } as unknown as CharacterResponse,
        scoring: { score: (item: ClientItem) => item.stats.spell_damage ?? 0, label: "Warlock", leveling: true, misses: () => false, requiresOf: () => null },
      }
    : null;
  const all = over.wearing ? [...list, over.wearing] : list;
  return buildVendorView({
    data: over.data ?? DATA,
    list: { items: all, byId: new Map(all.map((i) => [i.id, i])) } as unknown as ClientItemList,
    gear: GEAR,
    viewer,
    worn,
    showAll: over.showAll ?? false,
  });
}

function ids(result: VendorView, section: "gold" | "reputation"): number[] {
  const found = result.sections.find((s) => s.id === section);
  return (found?.cards ?? []).flatMap((c) => c.picks.map((p) => p.item.id)).sort((a, b) => a - b);
}

describe("decodeVendors", () => {
  it("takes the game files' standing first, and Classic's on the vendor otherwise", () => {
    expect(DATA.items.get(2)?.offers[0]).toMatchObject({ standing: { faction: "The League of Arathor", standing: "Revered" }, standingFrom: "client" });
    const vendorAsks = decodeVendors(
      { ...ITEMS_FILE, items: { "2": [200, "", 0] } },
      SOURCES_FILE,
    );
    expect(vendorAsks.items.get(2)?.offers[0]).toMatchObject({ standing: { standing: "Friendly" }, standingFrom: "classic" });
    expect(DATA.items.get(5)?.classicAsk).toEqual({ faction: "Stormpike Guard", standing: "Exalted" });
    expect(DATA.items.has(7)).toBe(false);
    expect(DATA.vendors.get(20)?.places).toEqual([{ kind: "instance", name: "Alterac Valley" }]);
  });

  it("decodes the generated files: every offer names a known vendor and every place a known zone", () => {
    const real = decodeVendors(items as unknown as VendorItemsFile, sources as unknown as VendorSourcesFile);
    expect(real.items.size).toBeGreaterThan(300);
    for (const item of real.items.values()) {
      for (const offer of item.offers) expect(real.vendors.has(offer.npcId)).toBe(true);
    }
    expect(real.halls.map((h) => h.faction).sort()).toEqual(["A", "H"]);
  });
});

describe("buildVendorView", () => {
  it("lists what your side can buy, apart by whether it needs a standing, without the weak items", () => {
    const result = view();
    expect(ids(result, "gold")).toEqual([1]);
    expect(ids(result, "reputation")).toEqual([2, 5]);
    expect(result).toMatchObject({ itemCount: 3, vendorCount: 2, hiddenCount: 1 });
  });

  it("lists the weak ones too when asked, still not the other side's", () => {
    const result = view({ showAll: true });
    expect(ids(result, "gold")).toEqual([1, 4]);
    expect(result.hiddenCount).toBe(0);
  });

  it("measures each item against the best of its slot", () => {
    const picks = view().sections.flatMap((s) => s.cards.flatMap((c) => c.picks));
    expect(picks.find((p) => p.item.id === 2)?.pctOfBest).toBe(100);
    expect(picks.find((p) => p.item.id === 1)?.pctOfBest).toBe(75);
  });

  it("lists only upgrades over what the character wears", () => {
    const result = view({ wearing: neck(99, 35) });
    expect(ids(result, "gold")).toEqual([]);
    expect(ids(result, "reputation")).toEqual([2]);
    expect(result.hiddenCount).toBe(3);
  });

  it("doesn't offer a second copy of what you already wear", () => {
    const band = neck(1, 30, { slot: "finger", name: "Band" });
    const other = neck(99, 5, { slot: "finger" });
    const worn = [
      { slot: "FINGER_1", item_id: 1, name: "Band" },
      { slot: "FINGER_2", item_id: 99, name: other.name },
    ];
    expect(ids(view({ items: [band, other], worn }), "gold")).toEqual([]);
    expect(ids(view({ items: [band, other], worn, showAll: true }), "gold")).toEqual([1]);
  });

  describe("off hands", () => {
    const orb = neck(1, 30, { slot: "held_in_off_hand" });
    const dagger = neck(1, 30, { slot: "off_hand", itemType: "Dagger", stats: { spell_damage: 30, strength: 30 } });
    const staff = neck(98, 5, { slot: "two_hand", itemType: "Staff" });

    it("aren't offered to someone holding a two-hander", () => {
      const worn = [{ slot: "MAIN_HAND", item_id: 98, name: staff.name, inventory_type: "TWOHWEAPON" }];
      expect(ids(view({ items: [orb, staff], worn }), "gold")).toEqual([]);
      // Nor when the two-hander isn't in our item data.
      expect(ids(view({ items: [orb], worn }), "gold")).toEqual([]);
    });

    it("that are weapons aren't offered in place of a shield", () => {
      const worn = [{ slot: "OFF_HAND", item_id: 98, name: "Shield", inventory_type: "SHIELD" }];
      const shield = neck(98, 5, { slot: "off_hand", itemType: "Shield", stats: { spell_damage: 5, strength: 5 } });
      expect(ids(view({ items: [dagger, shield], worn, viewer: { classId: "warrior", specId: "protection" } }), "gold")).toEqual([]);
    });
  });

  it("keeps the best few per slot and the strongest of one name", () => {
    const many = [1, 2, 3, 4, 5, 6].map((id) => neck(id, 30 + id));
    const rows = Object.fromEntries(many.map((i) => [String(i.id), [[30, 0, 0, [], []]] as VendorSourcesFile["items"][string]]));
    const data = decodeVendors(
      { ...ITEMS_FILE, items: Object.fromEntries(many.map((i) => [String(i.id), [1, "", 0]])) },
      { ...SOURCES_FILE, items: rows, classicAsks: {} },
    );
    expect(ids(view({ items: many, data }), "gold")).toHaveLength(VENDOR_PICKS_PER_SLOT);
    const sameName = many.map((i) => ({ ...i, name: "Band" }));
    expect(ids(view({ items: sameName, data }), "gold")).toEqual([6]);
  });

  it("leaves out what the class can't wear and what needs a higher level", () => {
    const result = view({ items: [neck(1, 30, { classes: ["mage"] }), neck(5, 30, { requiredLevel: 50 })] });
    expect(result.sections).toEqual([]);
    expect(result.itemCount).toBe(0);
  });
});
