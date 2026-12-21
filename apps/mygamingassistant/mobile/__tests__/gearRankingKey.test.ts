import type { GearRanking } from "@mygamingassistant/api-client/wow/types/gearRanking";
import type { GearSlotResult } from "@mygamingassistant/api-client/wow/types/gearSlotResult";
import type { RankedGearItem } from "@mygamingassistant/api-client/wow/types/rankedGearItem";
import { gearRankingKey } from "../src/utils/gearRankingKey";

const ranked = (id: number) => ({ item: { id } }) as RankedGearItem;
const slot = (top: number[], unknownEpics: number[] = []) => ({ top: top.map(ranked), nextUpgrade: null, unknownEpics: unknownEpics.map(ranked) }) as unknown as GearSlotResult;
const ranking = (...slots: GearSlotResult[]): GearRanking => ({ slots, unknownLevelCount: 0 });

describe("the key of a ranking", () => {
  it("is 0 with no ranking", () => {
    expect(gearRankingKey(null)).toBe(0);
  });

  it("is the same for the same items, and differs for other items, their order or unknown-source epics", () => {
    const key = gearRankingKey(ranking(slot([1, 2]), slot([3])));
    expect(gearRankingKey(ranking(slot([1, 2]), slot([3])))).toBe(key);
    expect(gearRankingKey(ranking(slot([1, 4]), slot([3])))).not.toBe(key);
    expect(gearRankingKey(ranking(slot([2, 1]), slot([3])))).not.toBe(key);
    expect(gearRankingKey(ranking(slot([1, 2]), slot([3], [9])))).not.toBe(key);
  });
});
