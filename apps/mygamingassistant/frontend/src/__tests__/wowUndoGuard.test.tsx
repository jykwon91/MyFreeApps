/**
 * Reset's Undo must never write once its page is gone: it used to rewrite whatever page the player had moved to
 * (a talent query onto the Legacy planner, a Mage build onto the Warrior page).
 *
 * Run: npm run test -- wowUndoGuard
 */
import { act, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { subscribe, subscribeDismiss } from "@platform/ui/lib/toast-store";
import type { ToastEvent } from "@platform/ui/types/toast-event";
import { useTalentBuild } from "@mygamingassistant/api-client/wow/hooks/useTalentBuild";
import { guardedUndo } from "@mygamingassistant/api-client/wow/lib/undo/guardedUndo";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { useUndoToast } from "@/games/wow-forever/hooks/useUndoToast";
import { webPlatform } from "@/games/wow-forever/web/webPlatform";
import { talentTreesFixture } from "@/test/talentTreesFixture";

const TREES = talentTreesFixture();
const toasts: ToastEvent[] = [];
const dismissed: string[] = [];
let stops: (() => void)[] = [];

beforeEach(() => {
  configureWowPlatform(webPlatform);
  toasts.length = 0;
  dismissed.length = 0;
  stops = [subscribe((toast) => toasts.push(toast)), subscribeDismiss((id) => dismissed.push(id))];
});
afterEach(() => stops.forEach((stop) => stop()));

function Calculator() {
  const { reset, restore, build, level, order } = useTalentBuild(TREES);
  const showUndo = useUndoToast();
  return (
    <button type="button" onClick={() => { reset(); showUndo("Reset", () => restore({ build, level, order })); }}>
      reset
    </button>
  );
}

function setup() {
  const router = createMemoryRouter(
    [
      { path: "/talents/mage", element: <Calculator /> },
      { path: "/talents/warrior", element: <p>warrior page</p> },
    ],
    { initialEntries: ["/talents/mage?b=2-1--&o=00"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("Reset's Undo", () => {
  it("still restores while the page is open", async () => {
    const router = setup();
    act(() => screen.getByRole("button", { name: "reset" }).click());
    expect(router.state.location.search).toBe("");
    await act(async () => toasts[0].action?.onClick());
    expect(new URLSearchParams(router.state.location.search).get("b")).toBe("2-1--");
  });

  it("writes nothing and is dismissed once the player has left the page", async () => {
    const router = setup();
    act(() => screen.getByRole("button", { name: "reset" }).click());
    await act(async () => router.navigate("/talents/warrior"));
    expect(dismissed).toEqual([toasts[0].id]);
    await act(async () => toasts[0].action?.onClick());
    expect(router.state.location.pathname).toBe("/talents/warrior");
    expect(router.state.location.search).toBe("");
  });
});

describe("guardedUndo", () => {
  it("runs the undo only while the screen is active", () => {
    const undo = vi.fn();
    let active = true;
    const guarded = guardedUndo(() => active, undo);
    guarded();
    active = false;
    guarded();
    expect(undo).toHaveBeenCalledTimes(1);
  });
});
