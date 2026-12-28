/**
 * The Legacy planner's Undo after Reset puts the plan back only while nothing has been spent since: a point the player
 * spent after the Reset is theirs, and an old plan must not overwrite it.
 *
 * Run: npm run test -- wowLegacyUndo
 */
import { useEffect } from "react";
import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import legacyJson from "@mygamingassistant/api-client/wow/data/legacy/legacy.json";
import { useLegacyPlan } from "@mygamingassistant/api-client/wow/hooks/useLegacyPlan";
import { decodeLegacy } from "@mygamingassistant/api-client/wow/lib/legacy/decodeLegacy";
import { totalSpent } from "@mygamingassistant/api-client/wow/lib/legacy/legacyRules";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { LegacyDataFile } from "@mygamingassistant/api-client/wow/types/legacy/legacyDataFile";
import type { LegacyPlanState } from "@mygamingassistant/api-client/wow/types/legacy/legacyPlanState";
import { webPlatform } from "@/games/wow-forever/web/webPlatform";

const data = decodeLegacy(legacyJson as unknown as LegacyDataFile);
const seen: { latest?: LegacyPlanState } = {};
const planner = (): LegacyPlanState => {
  if (!seen.latest) throw new Error("the planner hasn't rendered");
  return seen.latest;
};

function Probe() {
  const state = useLegacyPlan(data);
  useEffect(() => {
    seen.latest = state;
  });
  return null;
}

beforeEach(() => {
  configureWowPlatform(webPlatform);
  render(<RouterProvider router={createMemoryRouter([{ path: "*", element: <Probe /> }], { initialEntries: ["/wow-forever/legacy"] })} />);
});

describe("the Legacy planner's Undo", () => {
  it("puts the plan back after a Reset that nothing followed", () => {
    act(() => void planner().add(0, 0));
    const before = planner().plan;
    act(() => planner().reset());
    expect(totalSpent(planner().plan)).toBe(0);
    let restored = false;
    act(() => {
      restored = planner().restore(before);
    });
    expect(restored).toBe(true);
    expect(planner().plan).toEqual(before);
  });

  it("is inert once a point has been spent after the Reset", () => {
    act(() => void planner().add(0, 0));
    const before = planner().plan;
    act(() => planner().reset());
    act(() => void planner().add(1, 0));
    const after = planner().plan;
    let restored = true;
    act(() => {
      restored = planner().restore(before);
    });
    expect(restored).toBe(false);
    expect(planner().plan).toEqual(after);
  });
});
