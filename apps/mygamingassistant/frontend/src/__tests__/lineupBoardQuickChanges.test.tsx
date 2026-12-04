/**
 * The lineup map board keeps its view in the URL. Two changes made before the
 * first one renders must both reach the address bar (see wowFilterQuickChanges).
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { useAgentFilter } from "@/hooks/useAgentFilter";
import { useDesignKnobs } from "@/hooks/useDesignKnobs";
import { useMapBoardParams } from "@/hooks/useMapBoardParams";
import { useMapKeyboardShortcuts } from "@/hooks/useMapKeyboardShortcuts";

const UTILS = [
  { value: "smoke", label: "Smoke" },
  { value: "flash", label: "Flash" },
];

/** The board's URL writers wired as MapPage wires them. */
function BoardHarness() {
  const { updateParam, toggleParam, toggleUtil } = useMapBoardParams();
  const { onAgentChange } = useAgentFilter({ isValorant: true, agents: [], lineups: [] });
  const { setKnob } = useDesignKnobs();
  useMapKeyboardShortcuts({
    utilOptions: UTILS,
    side: "any",
    zone: "",
    cardCount: 0,
    activeCardIndex: 0,
    onSideChange: (side) => updateParam("side", side),
    onUtilToggle: toggleUtil,
    onCloseZonePanel: () => {},
    onActiveCardIndexChange: () => {},
    onToggleShortcutsHelp: () => {},
  });
  const buttons: [string, () => void][] = [
    ["Attack", () => updateParam("side", "side_a")],
    ["Grid", () => updateParam("view", "grid")],
    ["Smoke", () => toggleUtil("smoke")],
    ["Flash", () => toggleUtil("flash")],
    ["Zone", () => toggleParam("zone", "a-site")],
    ["Sova", () => onAgentChange("sova")],
    ["Two columns", () => setKnob("tilesPerRow", 2)],
  ];
  return (
    <>
      {buttons.map(([name, onClick]) => (
        <button key={name} type="button" onClick={onClick}>
          {name}
        </button>
      ))}
    </>
  );
}

/** Routers listen for Back until disposed, so each test's must go with it. */
const routers: ReturnType<typeof createBrowserRouter>[] = [];

function renderBoard(url = "/cs2/mirage") {
  window.history.replaceState(null, "", url);
  const router = createBrowserRouter([{ path: "*", element: <BoardHarness /> }]);
  routers.push(router);
  render(<RouterProvider router={router} />);
  act(() => {});
}

const click = (name: string) => () => fireEvent.click(screen.getByRole("button", { name }));
const press = (key: string) => () => fireEvent.keyDown(document, { key });
const atOnce = (...events: (() => void)[]) => act(() => events.forEach((event) => event()));
const query = () => Object.fromEntries(new URLSearchParams(window.location.search));

describe("map board changed faster than the page renders", () => {
  afterEach(() => {
    routers.splice(0).forEach((router) => router.dispose());
    window.history.replaceState(null, "", "/");
  });

  it("keeps changes from different controls", () => {
    renderBoard();
    atOnce(click("Attack"), click("Grid"), click("Sova"), click("Two columns"));
    expect(query()).toEqual({ side: "side_a", view: "grid", agent: "sova", cols: "2" });
  });

  it("keeps two utility chips", () => {
    renderBoard();
    atOnce(click("Smoke"), click("Flash"));
    expect(query()).toEqual({ util: "smoke,flash" });
    atOnce(click("Smoke"), click("Flash"));
    expect(query()).toEqual({});
  });

  it("clears a zone clicked twice", () => {
    renderBoard();
    atOnce(click("Zone"), click("Zone"));
    expect(query()).toEqual({});
  });

  it("keeps keyboard shortcuts pressed together", () => {
    renderBoard();
    atOnce(press("q"), press("w"), press("1"), press("c"), press("p"));
    expect(query()).toEqual({ util: "smoke,flash", side: "side_a", compact: "1", round: "1" });
  });
});
