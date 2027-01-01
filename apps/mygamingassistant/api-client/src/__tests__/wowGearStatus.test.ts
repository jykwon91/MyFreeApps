import { describe, expect, it } from "vitest";
import { GEAR_COPY } from "../wow/data/gear/gearCopy";
import { DEFAULT_GEAR_SETTINGS } from "../wow/gear/gearSettings";
import { gearHeading } from "../wow/gear/gearHeading";
import { gearStatusMessage } from "../wow/lib/gear/gearStatusMessage";
import type { GearDataState } from "../wow/types/gearDataState";
import type { GearPageRanking } from "../wow/types/gearPageRanking";
import type { GearRanking } from "../wow/types/gearRanking";

const SETTINGS = { ...DEFAULT_GEAR_SETTINGS, level: 30 };
const RANKING: GearRanking = { slots: [], unknownLevelCount: 0 };
const LOADING: GearDataState = { status: "loading" };
const FAILED: GearDataState = { status: "error", retry: () => undefined, retrying: false };
const page = (patch: Partial<GearPageRanking>): GearPageRanking => ({ ranking: null, level: 30, leveling: true, ...patch });

describe("what the Best gear tables say they are doing", () => {
  it("says the items are loading until there is a ranking", () => {
    expect(gearStatusMessage(SETTINGS, LOADING, page({}))).toBe(GEAR_COPY.loadingItems);
  });

  it("says the items couldn't load, before anything else", () => {
    expect(gearStatusMessage(SETTINGS, FAILED, page({ level: null }))).toBe(GEAR_COPY.itemsLoadStatus);
  });

  it("asks for a level when there is none", () => {
    expect(gearStatusMessage(SETTINGS, LOADING, page({ level: null }))).toBe(GEAR_COPY.enterLevelStatus);
  });

  it("gives the ranking's heading once there is one", () => {
    expect(gearStatusMessage(SETTINGS, LOADING, page({ ranking: RANKING }))).toBe(gearHeading(SETTINGS, 30, true));
  });
});
