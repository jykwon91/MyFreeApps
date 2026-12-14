import { describe, expect, it } from "vitest";
import { addUpload } from "../wow/lib/advisor/readUpload";
import { NO_UPLOADS } from "../wow/lib/advisor/uploadsStore";
import { bisListProgress } from "../wow/lib/bisLists/bisListText";
import { bagsReadText } from "../wow/lib/owned/bagsReadText";
import { buildOwnedItems } from "../wow/lib/owned/buildOwnedItems";
import { heldItemIds } from "../wow/lib/owned/heldItemIds";
import { ownershipOf } from "../wow/lib/owned/ownershipOf";
import { ownershipStatus } from "../wow/lib/owned/ownershipStatus";
import { supplyHeldText } from "../wow/lib/owned/supplyHeldText";
import { autoSupplyTickIds } from "../wow/lib/raidPrep/autoSupplyTickIds";
import type { AdvisorBags } from "../wow/types/advisor/advisorBags";
import type { ConsumableRow } from "../wow/types/raidPrep/consumableRow";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 14);

const bags: AdvisorBags = {
  character: "Testy Tester",
  savedAt: NOW - 3 * 24 * HOUR,
  items: {
    "13446": { bags: 3, bank: 2, mail: 0, auctions: 0, unbound: 5 },
    "5634": { bags: 0, bank: 1, mail: 0, auctions: 0, unbound: 1 },
    "9206": { bags: 0, bank: 0, mail: 4, auctions: 2, unbound: 4 },
  },
};

const input = { character: "Testy Tester", sameClass: true, worn: [20534, 13446], bags };

describe("buildOwnedItems", () => {
  it("counts bags and bank apart, and stacks per item", () => {
    const owned = buildOwnedItems(input);
    expect(owned.state).toBe("ready");
    expect(ownershipOf(owned, 5634)).toMatchObject({ bags: 0, bank: 1, equipped: false });
    expect(ownershipOf(owned, "13446")).toMatchObject({ bags: 3, bank: 2 });
  });

  it("marks worn gear, including a worn item that is also in the bags", () => {
    const owned = buildOwnedItems(input);
    expect(ownershipOf(owned, 20534)).toEqual({ equipped: true, bags: 0, bank: 0, mail: 0, auctions: 0 });
    expect(ownershipOf(owned, 13446).equipped).toBe(true);
  });

  it("knows nothing of an unknown id", () => {
    expect(ownershipOf(buildOwnedItems(input), 999_999)).toEqual({ equipped: false, bags: 0, bank: 0, mail: 0, auctions: 0 });
  });

  it("without a bags file, still knows what is worn and says the rest is unknown", () => {
    const owned = buildOwnedItems({ ...input, bags: null });
    expect(owned.state).toBe("no-bags");
    expect(owned.bagsSavedAt).toBeNull();
    expect(ownershipStatus(owned, 20534)).toBe("equipped");
    expect(ownershipStatus(owned, 5634)).toBe("unknown");
  });

  it("knows nothing with nobody selected, or for another class's page", () => {
    expect(buildOwnedItems({ ...input, character: null }).state).toBe("no-character");
    const other = buildOwnedItems({ ...input, sameClass: false });
    expect(other.state).toBe("other-class");
    expect(other.items.size).toBe(0);
  });

  it("keeps when the file was written, so a stale reading can be said so", () => {
    expect(buildOwnedItems(input).bagsSavedAt).toBe(bags.savedAt);
  });
});

describe("ownershipStatus", () => {
  const owned = buildOwnedItems(input);
  it("is equipped before carried, carried for bags or bank, missing only once bags were read", () => {
    expect(ownershipStatus(owned, 13446)).toBe("equipped");
    expect(ownershipStatus(owned, 5634)).toBe("carried");
    expect(ownershipStatus(owned, 424242)).toBe("missing");
  });

  it("does not count mail or auctions as carried", () => {
    expect(ownershipStatus(owned, 9206)).toBe("missing");
  });
});

describe("heldItemIds", () => {
  it("is what is worn or in the bags or bank", () => {
    expect([...heldItemIds(buildOwnedItems(input))].sort()).toEqual(["13446", "20534", "5634"]);
  });
});

describe("bagsReadText", () => {
  it("says how long ago, and doubts a reading over a day old", () => {
    expect(bagsReadText(bags.savedAt, NOW)).toEqual({ text: "Bags and bank last read 3 days ago", stale: true });
    expect(bagsReadText(NOW - 2 * HOUR, NOW)).toEqual({ text: "Bags and bank last read 2 hours ago", stale: false });
  });
});

describe("raid supplies", () => {
  const rows: ConsumableRow[] = [
    [13446, "essential", "heal"],
    [5634, "recommended", "stuns"],
    [9206, "recommended", "strength"],
    [18045, "essential", "agility"],
  ];
  const owned = buildOwnedItems(input);

  it("ticks the supplies in the bags or bank and not the ones only in the mail or missing", () => {
    expect([...autoSupplyTickIds("onyxia", rows, owned)].sort()).toEqual(["onyxia:supply:13446", "onyxia:supply:5634"]);
  });

  it("ticks nothing when the bags are unknown", () => {
    expect(autoSupplyTickIds("onyxia", rows, buildOwnedItems({ ...input, worn: [], bags: null })).size).toBe(0);
  });

  it("says how many are packed, and where when it is both", () => {
    expect(supplyHeldText(ownershipOf(owned, 13446), true)).toBe("Packed automatically: 5 in your bags or bank (3 in your bags, 2 in the bank)");
    expect(supplyHeldText(ownershipOf(owned, 5634), true)).toBe("Packed automatically: 1 in your bags or bank");
  });

  it("says none, and what waits in the mail, once the bags are known", () => {
    expect(supplyHeldText(ownershipOf(owned, 9206), true)).toBe("None in your bags or bank · 4 in the mail, not collected");
    expect(supplyHeldText(ownershipOf(owned, 18045), true)).toBe("None in your bags or bank");
  });

  it("says nothing without bags", () => {
    expect(supplyHeldText(ownershipOf(owned, 18045), false)).toBeNull();
  });
});

describe("from a real Syndicator file", () => {
  const FILE = `SYNDICATOR_DATA = { ["Characters"] = { ["Testy Tester-Realm"] = {
["details"] = { ["character"] = "Testy Tester" },
["bags"] = { { { ["itemID"] = 13446, ["itemCount"] = 3 }, { ["itemID"] = 13446, ["itemCount"] = 2 } } },
["bankTabs"] = { { ["slots"] = { { ["itemID"] = 5634, ["itemCount"] = 1 } } } },
} } }`;

  it("adds the stacks across slots", () => {
    const saved = addUpload(NO_UPLOADS, FILE, NOW, "Testy Tester").bags["testy tester"];
    const owned = buildOwnedItems({ character: "Testy Tester", sameClass: true, worn: [], bags: saved });
    expect(ownershipOf(owned, 13446).bags).toBe(5);
    expect(ownershipOf(owned, 5634).bank).toBe(1);
  });
});

describe("bisListProgress", () => {
  const list = { items: { head: 1, neck: 2, back: 3 }, obtained: ["neck"] } as never;

  it("counts only the ticked rows without any held items", () => {
    expect(bisListProgress(list)).toEqual({ filled: 3, obtained: 1 });
  });

  it("also counts a row whose item is worn or carried, once", () => {
    expect(bisListProgress(list, new Set(["1", "2"]))).toEqual({ filled: 3, obtained: 2 });
  });
});
