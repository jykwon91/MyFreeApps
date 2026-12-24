import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.doUnmock("../wow/data/food/foodData");
  vi.resetModules();
});

describe("loadGoalFoodData", () => {
  it("hands back the foods and where recipes come from, once for any number of callers", async () => {
    const { loadGoalFoodData } = await import("../wow/lib/goalPlanner/loadGoalFoodData");
    const first = loadGoalFoodData();
    expect(loadGoalFoodData()).toBe(first);
    const { foods, sources } = await first;
    expect(foods.length).toBeGreaterThan(100);
    expect(foods.every((food) => typeof food.id === "number")).toBe(true);
    expect(sources.book("cooking")?.itemId).toBeGreaterThan(0);
  });

  it("forgets a failed load, so the next call tries again on the same module", async () => {
    vi.resetModules();
    let reads = 0;
    vi.doMock("../wow/data/food/foodData", () => ({
      get FOODS(): readonly { id: number }[] {
        reads += 1;
        if (reads === 1) throw new Error("offline");
        return [{ id: 1 }];
      },
    }));
    const { loadGoalFoodData } = await import("../wow/lib/goalPlanner/loadGoalFoodData");
    await expect(loadGoalFoodData()).rejects.toThrow("offline");
    const again = await loadGoalFoodData();
    expect(again.foods).toEqual([{ id: 1 }]);
    expect(loadGoalFoodData()).toBe(loadGoalFoodData());
  });
});
