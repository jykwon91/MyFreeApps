import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { RAID_PREP_LAST_RAID_STORAGE_KEY } from "../wow/data/raidPrep/raidPrepConfig";
import { RAID_PREP_RAIDS } from "../wow/data/raidPrep/raidPrepRaids";
import { readLastRaid, writeLastRaid } from "../wow/lib/raidPrep/lastRaid";
import { missingPicks } from "../wow/lib/raidPrep/missingPicks";
import { RAID_PARAM, raidFromParam } from "../wow/lib/raidPrep/raidFromParam";
import { configureWowPlatform } from "../wow/lib/platform/wowPlatform";
import type { ClientItem } from "../wow/types/clientItem";
import type { OwnedItems } from "../wow/types/owned/ownedItems";
import type { PreBisPlan } from "../wow/types/preBis/preBisPlan";
import type { WowPlatform } from "../wow/types/platform/wowPlatform";

const BARROW = RAID_PREP_RAIDS.find((r) => r.key === "barrow_deeps")!;
const HYJAL = RAID_PREP_RAIDS.find((r) => r.key === "hyjal_summit")!;
const ONYXIA = RAID_PREP_RAIDS.find((r) => r.key === "onyxia")!;

describe("the raid a link names", () => {
  it("is the raid named, among the raids on offer", () => {
    expect(RAID_PARAM).toBe("raid");
    expect(raidFromParam("hyjal_summit")).toBe(HYJAL);
    expect(raidFromParam("onyxia")).toBe(ONYXIA);
  });

  it("is the default raid for no name or one that isn't a raid", () => {
    expect(raidFromParam(null)).toBe(BARROW);
    expect(raidFromParam("nowhere")).toBe(BARROW);
  });

  it("falls back inside the raids offered: a raid left off the list is replaced, not shown", () => {
    const offered = [HYJAL, BARROW];
    expect(raidFromParam("onyxia", offered)).toBe(BARROW);
    expect(raidFromParam("hyjal_summit", offered)).toBe(HYJAL);
    expect(raidFromParam("onyxia", [HYJAL])).toBe(HYJAL);
  });
});

describe("the raid picked last time", () => {
  const stored = new Map<string, string>();
  const platform = {
    storage: {
      read: (key: string) => stored.get(key) ?? null,
      write: (key: string, value: string) => void stored.set(key, value),
      remove: (key: string) => void stored.delete(key),
    },
  } as unknown as WowPlatform;
  beforeAll(() => configureWowPlatform(platform));
  afterAll(() => stored.clear());

  it("is nothing before one was picked, and the raid written after", () => {
    expect(readLastRaid()).toBeNull();
    writeLastRaid("hyjal_summit");
    expect(readLastRaid()).toBe("hyjal_summit");
  });

  it("is nothing when what's stored isn't a raid", () => {
    stored.set(RAID_PREP_LAST_RAID_STORAGE_KEY, JSON.stringify("nowhere"));
    expect(readLastRaid()).toBeNull();
  });
});

describe("the picks still missing", () => {
  const item = (id: number) => ({ id, name: `Item ${id}` }) as unknown as ClientItem;
  const slot = (label: string, id: number | null) => ({ label, pick: id === null ? null : { ranked: { item: item(id) } } });
  const plan = { slots: [slot("Head", 1), slot("Neck", 2), slot("Back", 3), slot("Hands", null)] } as unknown as PreBisPlan;
  const owned = (held: Record<string, { equipped: boolean; bags: number; bank: number; mail: number }>): OwnedItems =>
    ({ items: new Map(Object.entries(held)) }) as unknown as OwnedItems;

  it("is every pick for a character with nothing, in slot order, leaving a slot with no pick out", () => {
    expect(missingPicks(plan, new Set(), owned({})).map((p) => [p.label, p.item.id])).toEqual([["Head", 1], ["Neck", 2], ["Back", 3]]);
  });

  it("leaves out a pick ticked on the Pre-raid BiS page, and one worn or carried, but not one only mailed", () => {
    const held = owned({ "2": { equipped: true, bags: 0, bank: 0, mail: 0 }, "3": { equipped: false, bags: 0, bank: 0, mail: 2 } });
    expect(missingPicks(plan, new Set(["1"]), held).map((p) => p.item.id)).toEqual([3]);
  });
});
