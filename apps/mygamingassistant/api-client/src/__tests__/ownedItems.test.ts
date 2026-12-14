import { describe, expect, it } from "vitest";
import { addUpload } from "../wow/lib/advisor/readUpload";
import { parseStoredBags } from "../wow/lib/advisor/parseStoredBags";
import { NO_UPLOADS, parseUploads } from "../wow/lib/advisor/uploadsStore";
import { bisListProgress } from "../wow/lib/bisLists/bisListText";
import { bagsReadText } from "../wow/lib/owned/bagsReadText";
import { buildOwnedItems } from "../wow/lib/owned/buildOwnedItems";
import { heldItemIds } from "../wow/lib/owned/heldItemIds";
import { ownershipLabel } from "../wow/lib/owned/ownershipLabel";
import { ownershipLocked } from "../wow/lib/owned/ownershipLocked";
import { ownershipOf } from "../wow/lib/owned/ownershipOf";
import { ownershipStatus } from "../wow/lib/owned/ownershipStatus";
import { supplyAutoPacked } from "../wow/lib/owned/supplyAutoPacked";
import { supplyHeldText } from "../wow/lib/owned/supplyHeldText";
import { tickedWithSupplies } from "../wow/lib/raidPrep/tickedWithSupplies";
import { supplyTickIds } from "../wow/lib/raidPrep/supplyTickIds";
import { supplyTickState } from "../wow/lib/raidPrep/supplyTickState";
import { supplyResetChanges } from "../wow/lib/raidPrep/supplyResetChanges";
import { supplyToggleChanges } from "../wow/lib/raidPrep/supplyToggleChanges";
import { supplyTickId, supplyUnpackedId } from "../wow/lib/raidPrep/raidPrepIds";
import { raidPrepStages } from "../wow/lib/raidPrep/raidPrepStages";
import type { AdvisorBags } from "../wow/types/advisor/advisorBags";
import type { ConsumableRow } from "../wow/types/raidPrep/consumableRow";

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 14);

const bags: AdvisorBags = {
  character: "Testy Tester",
  savedAt: NOW - 3 * HOUR,
  items: {
    "13446": { bags: 3, bank: 2, mail: 0, auctions: 0, unbound: 5 },
    "5634": { bags: 0, bank: 1, mail: 0, auctions: 0, unbound: 1 },
    "9206": { bags: 0, bank: 0, mail: 4, auctions: 2, unbound: 4 },
  },
};

const input = { character: "Testy Tester", sameClass: true, worn: [20534, 13446], bags, now: NOW };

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

  it("keeps when the file was written, and whether that is old", () => {
    expect(buildOwnedItems(input).bagsSavedAt).toBe(bags.savedAt);
    expect(buildOwnedItems(input).bagsStale).toBe(false);
    expect(buildOwnedItems({ ...input, now: NOW + 3 * 24 * HOUR }).bagsStale).toBe(true);
  });

  it("doesn't trust a reading whose time can't be read: no bags, nothing carried, nothing auto-ticked", () => {
    const owned = buildOwnedItems({ ...input, bags: { ...bags, savedAt: 1e20 } });
    expect(owned.state).toBe("no-bags");
    expect(owned.bagsSavedAt).toBeNull();
    expect(ownershipStatus(owned, 5634)).toBe("unknown");
    expect(supplyAutoPacked(ownershipOf(owned, 13446), owned)).toBe(false);
  });
});

describe("ownershipStatus", () => {
  const owned = buildOwnedItems(input);
  it("is equipped before carried, carried for bags or bank, missing once bags were read and worn gear loaded", () => {
    expect(ownershipStatus(owned, 13446)).toBe("equipped");
    expect(ownershipStatus(owned, 5634)).toBe("carried");
    expect(ownershipStatus(owned, 424242)).toBe("missing");
  });

  it("says mail for an item waiting in the mailbox, never missing", () => {
    expect(ownershipStatus(owned, 9206)).toBe("mail");
  });

  it("is unknown, never missing, while the worn gear hasn't loaded", () => {
    const loading = buildOwnedItems({ ...input, worn: null });
    expect(loading.wornKnown).toBe(false);
    expect(ownershipStatus(loading, 424242)).toBe("unknown");
    expect(ownershipStatus(loading, 20534)).toBe("unknown");
    expect(ownershipStatus(loading, 5634)).toBe("carried");
    expect(ownershipStatus(loading, 9206)).toBe("mail");
  });
});

describe("ownershipLabel and ownershipLocked", () => {
  it("words each state, and the player's own tick", () => {
    expect(ownershipLabel("equipped", false)).toBe("Wearing it");
    expect(ownershipLabel("carried", true)).toBe("In bags or bank");
    expect(ownershipLabel("mail", false)).toBe("In the mail");
    expect(ownershipLabel("missing", false)).toBe("Don't have it");
    expect(ownershipLabel("missing", true)).toBe("Have it (you ticked)");
    expect(ownershipLabel("unknown", false)).toBe("I have it");
  });

  it("locks only worn and carried", () => {
    expect(["equipped", "carried", "mail", "missing", "unknown"].filter((s) => ownershipLocked(s as never))).toEqual(["equipped", "carried"]);
  });
});

describe("heldItemIds", () => {
  it("is what is worn or in the bags or bank", () => {
    expect([...heldItemIds(buildOwnedItems(input))].sort()).toEqual(["13446", "20534", "5634"]);
  });
});

describe("bagsReadText", () => {
  it("says how long ago, and doubts a reading over a day old", () => {
    expect(bagsReadText(NOW - 3 * 24 * HOUR, NOW)).toEqual({ text: "Bags and bank last read 3 days ago", stale: true });
    expect(bagsReadText(NOW - 2 * HOUR, NOW)).toEqual({ text: "Bags and bank last read 2 hours ago", stale: false });
  });

  it("doesn't throw on a time a Date can't show", () => {
    expect(bagsReadText(1e20, NOW)).toBeNull();
    expect(bagsReadText(Number.NaN, NOW)).toBeNull();
  });
});

describe("raid supplies: bags pack, bank and mail don't", () => {
  const rows: ConsumableRow[] = [
    [13446, "essential", "heal"],
    [5634, "recommended", "stuns"],
    [9206, "recommended", "strength"],
    [18045, "essential", "agility"],
  ];
  const owned = buildOwnedItems(input);
  const none = new Set<string>();

  it("counts only the bags, and only while the reading is current", () => {
    expect(supplyAutoPacked(ownershipOf(owned, 13446), owned)).toBe(true);
    expect(supplyAutoPacked(ownershipOf(owned, 5634), owned)).toBe(false);
    expect(supplyAutoPacked(ownershipOf(owned, 9206), owned)).toBe(false);
    const old = buildOwnedItems({ ...input, now: NOW + 3 * 24 * HOUR });
    expect(supplyAutoPacked(ownershipOf(old, 13446), old)).toBe(false);
    const noBags = buildOwnedItems({ ...input, bags: null });
    expect(supplyAutoPacked(ownershipOf(noBags, 13446), noBags)).toBe(false);
  });

  it("the stage count and the row agree", () => {
    expect([...supplyTickIds("onyxia", rows, owned, none)]).toEqual(["onyxia:supply:13446"]);
    for (const [id] of rows) {
      expect(supplyTickState("onyxia", id, owned, none).checked).toBe(supplyTickIds("onyxia", rows, owned, none).has(supplyTickId("onyxia", id)));
    }
  });

  it("the stage progress counts the bags-packed one as done and is titled 'have some'", () => {
    const ticked = new Set([...none, ...supplyTickIds("onyxia", rows, owned, none)]);
    const stage = raidPrepStages({
      raid: { key: "onyxia" } as never,
      classId: "warlock",
      level: 60,
      steps: [],
      hasKey: false,
      plan: null,
      supplies: rows,
      ticked,
      owned: new Set(),
    }).find((s) => s.id === "supplies");
    expect(stage).toMatchObject({ title: "Consumables (have some)", done: 1, total: 4 });
  });

  it("says what you have in the bags and calls bank and mail not packed", () => {
    expect(supplyHeldText(ownershipOf(owned, 13446), owned)).toBe("You have 3 in your bags · 2 in the bank, not packed");
    expect(supplyHeldText(ownershipOf(owned, 5634), owned)).toBe("None in your bags · 1 in the bank, not packed");
    expect(supplyHeldText(ownershipOf(owned, 9206), owned)).toBe("None in your bags · 4 in the mail, not collected");
    expect(supplyHeldText(ownershipOf(owned, 18045), owned)).toBe("None in your bags");
  });

  it("an old reading is a hint only: the count stays, nothing is ticked", () => {
    const old = buildOwnedItems({ ...input, now: NOW + 3 * 24 * HOUR });
    expect(supplyHeldText(ownershipOf(old, 13446), old)).toContain("You have 3 in your bags");
    expect(supplyHeldText(ownershipOf(old, 13446), old)).toContain("nothing is ticked for you");
    expect(supplyTickIds("onyxia", rows, old, none).size).toBe(0);
  });

  it("says nothing without bags", () => {
    const noBags = buildOwnedItems({ ...input, bags: null });
    expect(supplyHeldText(ownershipOf(noBags, 18045), noBags)).toBeNull();
  });

  it("the player can untick an auto tick; it stays unticked for this reading and comes back with a newer one", () => {
    const off = supplyToggleChanges("onyxia", 13446, owned, none);
    expect(off).toEqual({ off: ["onyxia:supply:13446"], on: [supplyUnpackedId("onyxia", 13446, bags.savedAt)] });
    const ticked = new Set(off.on);
    expect(supplyTickState("onyxia", 13446, owned, ticked)).toEqual({ checked: false, manual: false, auto: false });
    const newer = buildOwnedItems({ ...input, bags: { ...bags, savedAt: bags.savedAt + HOUR } });
    expect(supplyTickState("onyxia", 13446, newer, ticked).checked).toBe(true);
  });

  it("ticking again clears the override; a supply not in the bags gets the player's own tick", () => {
    const unpacked = supplyUnpackedId("onyxia", 13446, bags.savedAt);
    expect(supplyToggleChanges("onyxia", 13446, owned, new Set([unpacked]))).toEqual({ off: [unpacked], on: [] });
    expect(supplyToggleChanges("onyxia", 18045, owned, none)).toEqual({ off: [], on: ["onyxia:supply:18045"] });
    const mine = new Set(["onyxia:supply:18045"]);
    expect(supplyTickState("onyxia", 18045, owned, mine)).toEqual({ checked: true, manual: true, auto: false });
    expect(supplyToggleChanges("onyxia", 18045, owned, mine)).toEqual({ off: ["onyxia:supply:18045"], on: [] });
  });

  it("the merge the checklist counts from agrees with each row", () => {
    const mine = new Set(["onyxia:supply:18045"]);
    const merged = tickedWithSupplies("onyxia", rows, owned, mine);
    for (const [id] of rows) {
      expect(merged.has(supplyTickId("onyxia", id))).toBe(supplyTickState("onyxia", id, owned, mine).checked);
    }
    expect([...merged].sort()).toEqual(["onyxia:supply:13446", "onyxia:supply:18045"]);
  });

  it("a supply the player ticked that is also in the bags is theirs; toggling it unticks it for this reading", () => {
    const mine = new Set(["onyxia:supply:13446"]);
    expect(supplyTickState("onyxia", 13446, owned, mine)).toEqual({ checked: true, manual: true, auto: false });
    const changes = supplyToggleChanges("onyxia", 13446, owned, mine);
    expect(changes).toEqual({ off: ["onyxia:supply:13446"], on: [supplyUnpackedId("onyxia", 13446, bags.savedAt)] });
    const after = new Set(changes.on);
    expect(supplyTickState("onyxia", 13446, owned, after).checked).toBe(false);
  });

  it("writing a new 'not packed' drops the ones for older files of the same supply, and only that supply", () => {
    const olderFile = supplyUnpackedId("onyxia", 13446, bags.savedAt - HOUR);
    const otherSupply = supplyUnpackedId("onyxia", 5634, bags.savedAt - HOUR);
    const otherRaid = supplyUnpackedId("hyjal_summit", 13446, bags.savedAt - HOUR);
    const stored = new Set([olderFile, otherSupply, otherRaid]);
    expect(supplyToggleChanges("onyxia", 13446, owned, stored).off).toContain(olderFile);
    expect(supplyToggleChanges("onyxia", 13446, owned, stored).off).not.toContain(otherSupply);
    expect(supplyToggleChanges("onyxia", 13446, owned, stored).off).not.toContain(otherRaid);
    expect(supplyResetChanges("onyxia", rows, owned, stored).off).toContain(olderFile);
    expect(supplyResetChanges("onyxia", rows, owned, stored).off).toContain(otherSupply);
    expect(supplyResetChanges("onyxia", rows, owned, stored).off).not.toContain(otherRaid);
  });

  it("'untick all' clears the player's ticks and the bags' auto ticks", () => {
    const { on, off } = supplyResetChanges("onyxia", rows, owned, none);
    expect(off).toHaveLength(4);
    expect(on).toEqual([supplyUnpackedId("onyxia", 13446, bags.savedAt)]);
    const after = new Set(on);
    expect(supplyTickIds("onyxia", rows, owned, after).size).toBe(0);
  });
});

describe("stored bags", () => {
  const good = { character: "Testy Tester", savedAt: 5000, items: { "1": { bags: 1, bank: 0, mail: 0, auctions: 0, unbound: 1 } } };

  it("keeps good entries and drops the ones that aren't what we wrote", () => {
    const kept = parseStoredBags({
      ok: good,
      noName: { ...good, character: 7 },
      badTime: { ...good, savedAt: "yesterday" },
      hugeTime: { ...good, savedAt: 1e20 },
      noItems: { character: "X", savedAt: 1 },
      badCount: { ...good, items: { "1": { bags: "3", bank: 0, mail: 0, auctions: 0, unbound: 0 } } },
      negative: { ...good, items: { "1": { bags: -1, bank: 0, mail: 0, auctions: 0, unbound: 0 } } },
      missingCount: { ...good, items: { "1": { bags: 1 } } },
      nothing: null,
    });
    expect(Object.keys(kept)).toEqual(["ok"]);
  });

  it("copes with the bags being no object at all", () => {
    expect(parseStoredBags("nope")).toEqual({});
    expect(parseStoredBags([good])).toEqual({});
  });

  it("is applied when the uploads are read from storage", () => {
    const read = parseUploads({ bags: { ok: good, bad: { character: 1 } }, log: null });
    expect(Object.keys(read?.bags ?? {})).toEqual(["ok"]);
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
    const owned = buildOwnedItems({ character: "Testy Tester", sameClass: true, worn: [], bags: saved, now: NOW });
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
