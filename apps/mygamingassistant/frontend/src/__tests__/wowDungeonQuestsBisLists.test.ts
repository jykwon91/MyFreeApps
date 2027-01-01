import { describe, expect, it } from "vitest";
import bisListsStandIn from "../../addon/MGADungeonQuests/BisLists.lua?raw";
import { bisAddonSlotGroup } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/bisAddonSlotGroup";
import { bisListsLua } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/bisListsLua";
import { defaultBisAddonSelection, hasBisItems } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/defaultBisAddonSelection";
import { loadBisAddonLists } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/loadBisAddonLists";
import { packedDayText } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/packedDayText";
import { packedListsChanged } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/packedListsChanged";
import { parsePackedBisLists } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/parsePackedBisLists";
import type { BisList } from "@mygamingassistant/api-client/wow/types/bisLists/bisList";
import type { BisAddonList } from "@mygamingassistant/api-client/wow/types/dungeonQuestsAddon/bisAddonList";
import { FACTION } from "@mygamingassistant/api-client/wow/types/worldMap";

function list(id: string, overrides: Partial<BisList> = {}): BisList {
  return {
    id,
    name: `List ${id}`,
    classId: "warlock",
    specId: "affliction",
    phase: "preraid",
    items: { head: 16698 },
    obtained: [],
    updatedAt: 100,
    ...overrides,
  };
}

describe("BisLists.lua for MGA Dungeon Quests", () => {
  it("with no lists is the file the repo ships, with no packed date", () => {
    expect(bisListsLua([], "9 Dec 2026")).toBe(bisListsStandIn);
    expect(bisListsStandIn).not.toContain("packed =");
  });

  it("writes each list's class, spec, tag and rank, and each item's slot, group and both factions' way to get it", () => {
    const vendor = (zone: string) => ({ kind: "vendor" as const, place: zone, detail: `Buy from "Bob", ${zone}` });
    const lists: BisAddonList[] = [
      {
        name: 'Affli "raid"',
        classId: "warlock",
        specId: "affliction",
        phase: "raid",
        items: [{ slot: "finger2", id: 9200, name: "Band", places: { [FACTION.alliance]: vendor("Stormwind City"), [FACTION.horde]: vendor("Orgrimmar") } }],
      },
    ];
    expect(bisListsLua(lists, "9 Dec 2026").split("\n").slice(2)).toEqual([
      "MGADungeonQuestsBisData = {",
      '  packed = "9 Dec 2026",',
      "  lists = {",
      '    {name = "Affli \\"raid\\"", class = "warlock", className = "Warlock", spec = "affliction", tag = "BiS", rank = 3, items = {',
      '      {id = 9200, name = "Band", slot = "Ring 2", group = "finger", ' +
        'alliance = {place = "Stormwind City", detail = "Buy from \\"Bob\\", Stormwind City"}, ' +
        'horde = {place = "Orgrimmar", detail = "Buy from \\"Bob\\", Orgrimmar"}},',
      "    }},",
      "  },",
      "}",
      "",
    ]);
  });

  it("groups a two-hander with the one-handers, the rings and trinkets together, and every other slot alone", () => {
    expect(["two_hand", "main_hand", "off_hand"].map((s) => bisAddonSlotGroup(s as "two_hand"))).toEqual(["weapons", "weapons", "weapons"]);
    expect(bisAddonSlotGroup("finger1")).toBe(bisAddonSlotGroup("finger2"));
    expect(bisAddonSlotGroup("trinket1")).toBe(bisAddonSlotGroup("trinket2"));
    expect(bisAddonSlotGroup("ranged")).toBe("ranged");
  });

  it("loads each item's page for its name and where to get it, in slot order, and says when there's no page", async () => {
    const [packed] = await loadBisAddonLists([
      // Out of slot order on purpose: a tabard nobody sells as gear, a ring id with no item, a Classic item Forever
      // hasn't shown, a staff from Stratholme, a crafted hood.
      list("a", { items: { back: 20131, finger1: 9999999, finger2: 17, two_hand: 13353, head: 14111 } }),
    ]);
    expect(packed.items.map((i) => [i.slot, i.id, i.name, i.places[FACTION.alliance].place, i.places[FACTION.alliance].detail])).toEqual([
      ["head", 14111, "Felcloth Hood", "Tailoring", "Craft Felcloth Hood (skill 245), or buy it from someone who can"],
      ["back", 20131, "Battle Tabard of the Defilers", "The Defilers", "A reputation reward: it takes Exalted standing."],
      ["finger1", 9999999, "Item #9999999", "Not known yet", "There's no item with this id in the game files."],
      ["finger2", 17, "Martin Fury", "Not known yet", "It hasn't appeared in WoW Forever's game files yet, so where to get it isn't known."],
      ["two_hand", 13353, "Book of the Dead", "Stratholme", "Drops from Balnazzar"],
    ]);
    expect(packed.items.every((i) => i.places[FACTION.horde].place === i.places[FACTION.alliance].place)).toBe(true);
    expect(packed).toMatchObject({ name: "List a", classId: "warlock", specId: "affliction", phase: "preraid" });
  }, 60_000);
});

describe("which BiS lists the addon download packs", () => {
  const leveling = list("lv", { phase: "leveling" });
  const preraid = list("pre");
  const raid = list("raid", { phase: "raid" });
  const empty = list("empty", { items: {} });

  it("ticks pre-raid and raid lists the first time, else every list with items; never an empty one", () => {
    expect(hasBisItems(empty)).toBe(false);
    expect(defaultBisAddonSelection([leveling, preraid, raid, empty], null)).toEqual(["pre", "raid"]);
    expect(defaultBisAddonSelection([leveling, empty], null)).toEqual(["lv"]);
    expect(defaultBisAddonSelection([], null)).toEqual([]);
  });

  it("then ticks what this browser packed last time, if any of it is still there", () => {
    expect(defaultBisAddonSelection([leveling, preraid, raid], { packedAt: 1, lists: { lv: 100, gone: 5 } })).toEqual(["lv"]);
    expect(defaultBisAddonSelection([leveling, preraid, raid], { packedAt: 1, lists: { gone: 5 } })).toEqual(["pre", "raid"]);
  });

  it("says a packed list changed when it was edited or deleted since; not for a list it didn't pack", () => {
    const packed = { packedAt: 1, lists: { pre: 100 } };
    expect(packedListsChanged([preraid, raid], null)).toBe(false);
    expect(packedListsChanged([preraid, list("new", { updatedAt: 999 })], packed)).toBe(false);
    expect(packedListsChanged([{ ...preraid, updatedAt: 101 }], packed)).toBe(true);
    expect(packedListsChanged([raid], packed)).toBe(true);
  });

  it("reads the stored snapshot, dropping anything that isn't one", () => {
    expect(parsePackedBisLists({ packedAt: 5, lists: { a: 1, b: "x" } })).toEqual({ packedAt: 5, lists: { a: 1 } });
    expect(parsePackedBisLists({ packedAt: "5", lists: {} })).toBeNull();
    expect(parsePackedBisLists({ packedAt: 5 })).toBeNull();
    expect(parsePackedBisLists(null)).toBeNull();
  });

  it("writes the day the same way on the card and in game", () => {
    expect(packedDayText(new Date(2026, 11, 9, 12).getTime())).toBe("9 Dec 2026");
  });
});
