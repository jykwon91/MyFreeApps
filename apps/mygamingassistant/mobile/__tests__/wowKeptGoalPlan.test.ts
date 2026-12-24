import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import type { GoalPlan } from "@mygamingassistant/api-client/wow/types/goalPlanner/goalPlan";
import type { GoalPlanState } from "@mygamingassistant/api-client/wow/types/goalPlanner/goalPlanState";
import { renderHook } from "@testing-library/react-native";
import { useKeptGoalPlan } from "../src/hooks/useKeptGoalPlan";

const plan = (crafts: number) => ({ crafts }) as GoalPlan;
const ready = (made: GoalPlan, withoutPrices = false): GoalPlanState => ({ status: LOAD_STATUS.ready, plan: made, withoutPrices, isCurrent: true });
const LOADING: GoalPlanState = { status: LOAD_STATUS.loading };
const FAILED: GoalPlanState = { status: LOAD_STATUS.error, retry: jest.fn(), retrying: false };

describe("keeping the last route while the next is worked out", () => {
  it("shows the outline, not an update, on the first load", async () => {
    const { result } = await renderHook(() => useKeptGoalPlan(LOADING));
    expect(result.current).toEqual({ state: LOADING, isUpdating: false });
  });

  it("keeps the ready route on screen, marked as updating, while a newer one loads, and takes the newer one when it arrives", async () => {
    const first = ready(plan(1));
    const { result, rerender } = await renderHook(({ live }: { live: GoalPlanState }) => useKeptGoalPlan(live), { initialProps: { live: first } });
    expect(result.current).toEqual({ state: first, isUpdating: false });
    await rerender({ live: LOADING });
    expect(result.current.state).toBe(first);
    expect(result.current.isUpdating).toBe(true);
    const second = ready(plan(2));
    await rerender({ live: second });
    expect(result.current).toEqual({ state: second, isUpdating: false });
  });

  it("counts a same plan handed back in a new object as no change, so it renders once more and not in a loop", async () => {
    const made = plan(3);
    let renders = 0;
    const { rerender } = await renderHook(({ live }: { live: GoalPlanState }) => {
      renders += 1;
      return useKeptGoalPlan(live);
    }, { initialProps: { live: ready(made) } });
    const after = renders;
    await rerender({ live: ready(made) });
    expect(renders).toBe(after + 1);
  });

  it("follows prices that arrive or fail with the same plan", async () => {
    const made = plan(4);
    const { result, rerender } = await renderHook(({ live }: { live: GoalPlanState }) => useKeptGoalPlan(live), { initialProps: { live: ready(made, false) } });
    const without = ready(made, true);
    await rerender({ live: without });
    expect(result.current.state).toEqual(without);
  });

  it("shows a failure as it is, never the old route under it", async () => {
    const { result, rerender } = await renderHook(({ live }: { live: GoalPlanState }) => useKeptGoalPlan(live), { initialProps: { live: ready(plan(5)) } });
    await rerender({ live: FAILED });
    expect(result.current).toEqual({ state: FAILED, isUpdating: false });
  });
});
