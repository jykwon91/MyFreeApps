import { beforeEach, describe, expect, it, vi } from "vitest";
import raidPrepJson from "../wow/data/raidPrep/raidPrep.json";
import { loadAttunement } from "../wow/lib/raidPrep/loadAttunement";
import { loadResistGear } from "../wow/lib/raidPrep/loadResistGear";
import { fireResistance } from "../wow/lib/raidPrep/fireResistance";
import { loadPreBisSlots } from "../wow/lib/preBis/loadPreBisSlots";
import { loadQuestDetail } from "../wow/lib/quests/loadQuestDetail";
import { loadWorldMap } from "../wow/worldMap/loadWorldMap";
import { DEFAULT_GEAR_SETTINGS } from "../wow/gear/gearSettings";
import { FACTION } from "../wow/types/worldMap";
import type { ClientItem } from "../wow/types/clientItem";
import type { GearData } from "../wow/types/gearData";
import type { RaidPrepData } from "../wow/types/raidPrep/raidPrepData";

vi.mock("../wow/lib/preBis/loadPreBisSlots", () => ({ loadPreBisSlots: vi.fn() }));
vi.mock("../wow/lib/quests/loadQuestDetail", () => ({ loadQuestDetail: vi.fn() }));
vi.mock("../wow/worldMap/loadWorldMap", () => ({ loadWorldMap: vi.fn() }));

const slots = vi.mocked(loadPreBisSlots);
const questDetail = vi.mocked(loadQuestDetail);
const steps = (raidPrepJson as unknown as RaidPrepData).attunement[FACTION.alliance];
const settings = { ...DEFAULT_GEAR_SETTINGS, classId: "warlock", specId: "demonology", faction: FACTION.alliance } as const;
const SLOTS_RESULT = { slots: [], clashes: [], chains: [], patterns: [], instances: [], world: { zoneById: new Map(), questGivers: [] } } as unknown as Awaited<ReturnType<typeof loadPreBisSlots>>;
const fake = (items: readonly ClientItem[] = []) => items;
const gear = { slotsByClass: {} } as unknown as GearData;

describe("fireResistance", () => {
  it("adds all-resistance to fire resistance, and counts a missing stat as nothing", () => {
    expect(fireResistance({ stats: { fire_resistance: 12, all_resistance: 5 } } as unknown as ClientItem)).toBe(17);
    expect(fireResistance({ stats: { all_resistance: 5 } } as unknown as ClientItem)).toBe(5);
    expect(fireResistance({ stats: {} } as unknown as ClientItem)).toBe(0);
  });
});

describe("loadResistGear remembers its plan", () => {
  beforeEach(() => slots.mockReset());

  it("ranks and loads once per class, spec and faction, and again for another", async () => {
    slots.mockResolvedValue(SLOTS_RESULT);
    const items = fake();
    const first = await loadResistGear(items, gear, settings);
    expect(await loadResistGear(items, gear, settings)).toBe(first);
    expect(slots).toHaveBeenCalledTimes(1);
    await loadResistGear(items, gear, { ...settings, specId: "destruction" });
    expect(slots).toHaveBeenCalledTimes(2);
  });

  it("forgets a failure, so a retry runs it again", async () => {
    slots.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(SLOTS_RESULT);
    const items = fake();
    await expect(loadResistGear(items, gear, settings)).rejects.toThrow("offline");
    await expect(loadResistGear(items, gear, settings)).resolves.toMatchObject({ enchants: [], oils: [] });
    expect(slots).toHaveBeenCalledTimes(2);
  });
});

describe("loadAttunement", () => {
  beforeEach(() => {
    questDetail.mockReset();
    questDetail.mockResolvedValue({ quest: null } as unknown as Awaited<ReturnType<typeof loadQuestDetail>>);
  });

  it("reads only the pre-raid slice of the World Map, never the whole of it", async () => {
    await loadAttunement(steps, FACTION.horde);
    expect(vi.mocked(loadWorldMap)).not.toHaveBeenCalled();
  });

  it("reads each quest once per step list and faction, and again for the other faction", async () => {
    const own = [...steps];
    const first = await loadAttunement(own, FACTION.alliance);
    const reads = questDetail.mock.calls.length;
    expect(reads).toBeGreaterThan(0);
    expect(await loadAttunement(own, FACTION.alliance)).toBe(first);
    expect(questDetail).toHaveBeenCalledTimes(reads);
    await loadAttunement(own, FACTION.horde);
    expect(questDetail.mock.calls.length).toBeGreaterThan(reads);
  });

  it("forgets a failure, so a retry runs it again", async () => {
    const own = [...steps];
    questDetail.mockRejectedValueOnce(new Error("offline"));
    await expect(loadAttunement(own, FACTION.alliance)).rejects.toThrow("offline");
    await expect(loadAttunement(own, FACTION.alliance)).resolves.toBeInstanceOf(Map);
    expect(questDetail.mock.calls.length).toBeGreaterThan(own.filter((step) => step.questId !== null).length);
  });
});
