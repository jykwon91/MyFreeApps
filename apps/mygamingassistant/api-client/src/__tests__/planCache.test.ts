import { describe, expect, it, vi } from "vitest";
import type { Directions, RouteEnd } from "../wow/worldMap/directions";
import type { PlanCache } from "../wow/types/planCache";
import { cachedPlan, hasPlan, PLAN_CACHE_LIMIT, planKey } from "../wow/worldMap/planCache";

function end(wx: number, label: string): RouteEnd {
  return {
    world: { continent: 0, wx, wy: 5 },
    place: { label, zoneId: 1429, zoneName: "Elwynn Forest", subzone: "", x: wx, y: 5 },
  };
}

const ROUTE: Directions = { steps: [], usesFlight: false, seconds: 60, yards: 400, straightWalks: false };

describe("a planned route is kept for its two ends", () => {
  it("plans once however often it is asked for", () => {
    const cache: PlanCache = new Map();
    const plan = vi.fn(() => ROUTE);
    expect(cachedPlan(cache, end(1, "A"), end(2, "B"), plan)).toBe(ROUTE);
    expect(cachedPlan(cache, end(1, "A"), end(2, "B"), plan)).toBe(ROUTE);
    expect(plan).toHaveBeenCalledTimes(1);
  });

  it("says whether a route has been planned", () => {
    const cache: PlanCache = new Map();
    expect(hasPlan(cache, end(1, "A"), end(2, "B"))).toBe(false);
    cachedPlan(cache, end(1, "A"), end(2, "B"), () => ROUTE);
    expect(hasPlan(cache, end(1, "A"), end(2, "B"))).toBe(true);
    expect(hasPlan(cache, end(2, "B"), end(1, "A"))).toBe(false);
  });

  it("keeps 'no route' too, rather than searching again for it", () => {
    const cache: PlanCache = new Map();
    const plan = vi.fn(() => null);
    expect(cachedPlan(cache, end(1, "A"), end(2, "B"), plan)).toBeNull();
    expect(cachedPlan(cache, end(1, "A"), end(2, "B"), plan)).toBeNull();
    expect(plan).toHaveBeenCalledTimes(1);
  });

  it("plans again for other ends, and for the same ends the other way round", () => {
    const cache: PlanCache = new Map();
    const plan = vi.fn(() => ROUTE);
    cachedPlan(cache, end(1, "A"), end(2, "B"), plan);
    cachedPlan(cache, end(2, "B"), end(1, "A"), plan);
    cachedPlan(cache, end(1, "A"), end(3, "C"), plan);
    expect(plan).toHaveBeenCalledTimes(3);
    expect(planKey(end(1, "A"), end(2, "B"))).not.toBe(planKey(end(2, "B"), end(1, "A")));
  });

  it("forgets the oldest routes past its limit", () => {
    const cache: PlanCache = new Map();
    for (let n = 0; n <= PLAN_CACHE_LIMIT; n += 1) cachedPlan(cache, end(1, "A"), end(n + 10, "B"), () => ROUTE);
    expect(cache.size).toBe(PLAN_CACHE_LIMIT);
    expect(hasPlan(cache, end(1, "A"), end(10, "B"))).toBe(false);
    expect(hasPlan(cache, end(1, "A"), end(PLAN_CACHE_LIMIT + 10, "B"))).toBe(true);
  });

  it("keeps a route that is used again over ones added after it", () => {
    const cache: PlanCache = new Map();
    cachedPlan(cache, end(1, "A"), end(10, "B"), () => ROUTE);
    for (let n = 1; n < PLAN_CACHE_LIMIT; n += 1) cachedPlan(cache, end(1, "A"), end(n + 10, "B"), () => ROUTE);
    cachedPlan(cache, end(1, "A"), end(10, "B"), () => ROUTE);
    cachedPlan(cache, end(1, "A"), end(99, "B"), () => ROUTE);
    expect(hasPlan(cache, end(1, "A"), end(10, "B"))).toBe(true);
    expect(hasPlan(cache, end(1, "A"), end(11, "B"))).toBe(false);
  });
});
