import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Game, GameMap, MapZone, UtilityType } from "@mygamingassistant/api-client/types/game";
import type { GameMapZoneUtilityOptions } from "@/types/lineup/gameMapZoneUtilityOptions";
import type { GameMapZoneUtilityValue } from "@/types/lineup/gameMapZoneUtilityValue";
import GameMapZoneUtilitySelector from "../GameMapZoneUtilitySelector";

const GAME = { id: "g1", slug: "cs2", name: "CS2" } as Game;
const MAP = { id: "m1", slug: "mirage", name: "Mirage", minimap_url: null } as GameMap;
const ZONE = { id: "z1", slug: "a-site", name: "A Site" } as MapZone;
const UTIL = { id: "u1", slug: "smoke", name: "smoke" } as UtilityType;

const LOADED: GameMapZoneUtilityOptions = {
  games: [GAME],
  maps: [MAP],
  zones: [ZONE],
  utilityTypes: [UTIL],
  selectedGame: GAME,
  selectedMap: MAP,
  hasMapDetail: true,
  isMapsFetching: false,
  isMapDetailFetching: false,
};
const NOTHING_CHOSEN: GameMapZoneUtilityOptions = {
  ...LOADED,
  maps: undefined,
  zones: [],
  utilityTypes: [],
  selectedGame: null,
  selectedMap: null,
  hasMapDetail: false,
};
const FULL_VALUE: GameMapZoneUtilityValue = {
  gameId: "g1",
  mapId: "m1",
  standZoneId: "z1",
  targetZoneId: "z1",
  utilityTypeId: "u1",
};
const EMPTY_VALUE: GameMapZoneUtilityValue = {
  gameId: "",
  mapId: "",
  standZoneId: "",
  targetZoneId: "",
  utilityTypeId: "",
};
const ALL = ["game", "map", "utility", "standZone", "targetZone"] as const;

function renderSelector(
  variant: "compact" | "form",
  options: GameMapZoneUtilityOptions,
  value: GameMapZoneUtilityValue,
  extra: { onChange?: () => void; errors?: Record<string, string> } = {},
) {
  return render(
    <GameMapZoneUtilitySelector
      variant={variant}
      fields={ALL}
      value={value}
      options={options}
      onChange={extra.onChange ?? vi.fn()}
      errors={extra.errors}
    />,
  );
}

describe("GameMapZoneUtilitySelector — compact", () => {
  it("renders the five selects in the order the review e2e relies on", () => {
    renderSelector("compact", LOADED, FULL_VALUE);
    const labels = screen.getAllByRole("combobox").map((c) => c.closest("label")?.firstElementChild?.textContent);
    expect(labels).toEqual(["Game", "Map", "Utility type", "Stand zone", "Target zone"]);
  });

  it("shows the pick-first hints and disables dependents while nothing is chosen", () => {
    renderSelector("compact", NOTHING_CHOSEN, EMPTY_VALUE);
    const [game, map, utility, stand, target] = screen.getAllByRole("combobox");
    expect(game).toBeEnabled();
    expect(map).toBeDisabled();
    expect(map).toHaveDisplayValue("— pick a game first —");
    for (const el of [utility, stand, target]) {
      expect(el).toBeDisabled();
      expect(el).toHaveDisplayValue("— pick a map first —");
    }
  });

  it("shows Loading… and disables while the maps / map detail are fetching", () => {
    renderSelector(
      "compact",
      { ...LOADED, isMapsFetching: true, isMapDetailFetching: true },
      EMPTY_VALUE,
    );
    const [, map, utility] = screen.getAllByRole("combobox");
    expect(map).toBeDisabled();
    expect(map).toHaveDisplayValue("Loading…");
    expect(utility).toBeDisabled();
    expect(utility).toHaveDisplayValue("Loading…");
  });

  it("uses the choose-prompts and option names when loaded", () => {
    renderSelector("compact", LOADED, EMPTY_VALUE);
    const [game, map, utility, stand, target] = screen.getAllByRole("combobox");
    expect(game).toHaveDisplayValue("— choose a game —");
    expect(map).toHaveDisplayValue("— choose a map —");
    expect(utility).toHaveDisplayValue("— choose a utility —");
    expect(stand).toHaveDisplayValue("— choose a zone —");
    expect(target).toHaveDisplayValue("— choose a zone —");
    expect(screen.getByRole("option", { name: "CS2" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Mirage" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "smoke" })).toBeInTheDocument();
    expect(screen.getAllByRole("option", { name: "A Site" })).toHaveLength(2);
  });

  it("reports cascade resets through onChange", () => {
    const onChange = vi.fn();
    renderSelector("compact", LOADED, FULL_VALUE, { onChange });
    const [game, map] = screen.getAllByRole("combobox");
    fireEvent.change(map, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith({
      ...FULL_VALUE,
      mapId: "",
      standZoneId: "",
      targetZoneId: "",
    });
    fireEvent.change(game, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith(EMPTY_VALUE);
  });
});

describe("GameMapZoneUtilitySelector — form", () => {
  it("labels fields by their form copy and keeps the classic prompts", () => {
    renderSelector("form", LOADED, EMPTY_VALUE);
    expect(screen.getByRole("combobox", { name: "Game" })).toHaveDisplayValue("Select game…");
    expect(screen.getByRole("combobox", { name: "Map" })).toHaveDisplayValue("Select map…");
    expect(
      screen.getByRole("combobox", { name: "Target zone (where it lands)" }),
    ).toHaveDisplayValue("Select zone…");
    expect(
      screen.getByRole("combobox", { name: "Stand zone (where you throw from)" }),
    ).toHaveDisplayValue("Select zone…");
    expect(screen.getByRole("combobox", { name: "Utility type" })).toHaveDisplayValue("Select utility…");
    expect(screen.getByRole("option", { name: "smoke" })).toHaveClass("capitalize");
  });

  it("disables each select until its own data has loaded, with no hint text", () => {
    renderSelector("form", { ...NOTHING_CHOSEN, games: undefined }, EMPTY_VALUE);
    expect(screen.getByRole("combobox", { name: "Game" })).toBeDisabled();
    const map = screen.getByRole("combobox", { name: "Map" });
    expect(map).toBeDisabled();
    expect(map).toHaveDisplayValue("Select map…");
    expect(screen.getByRole("combobox", { name: "Utility type" })).toBeDisabled();
  });

  it("enables dependents once the map detail is loaded", () => {
    renderSelector("form", LOADED, FULL_VALUE);
    for (const c of screen.getAllByRole("combobox")) expect(c).toBeEnabled();
  });

  it("shows a field's validation message under it", () => {
    renderSelector("form", LOADED, EMPTY_VALUE, { errors: { targetZone: "Target zone is required" } });
    expect(screen.getByText("Target zone is required")).toHaveClass("text-destructive");
  });
});

describe("GameMapZoneUtilitySelector — stale or missing lists block the dependents", () => {
  const VARIANTS = ["compact", "form"] as const;

  it.each(VARIANTS)("%s: disables Map while the game's maps are not loaded", (variant) => {
    renderSelector(variant, { ...LOADED, maps: undefined, selectedMap: null }, {
      ...EMPTY_VALUE,
      gameId: "g1",
    });
    expect(screen.getAllByRole("combobox")[1]).toBeDisabled();
  });

  it.each(VARIANTS)("%s: disables Map while maps refetch (previous game's maps still cached)", (variant) => {
    renderSelector(variant, { ...LOADED, isMapsFetching: true }, FULL_VALUE);
    expect(screen.getAllByRole("combobox")[1]).toBeDisabled();
  });

  it.each(VARIANTS)("%s: disables zones and utility while the map detail is not loaded", (variant) => {
    renderSelector(variant, { ...LOADED, hasMapDetail: false, zones: [], utilityTypes: [] }, FULL_VALUE);
    const [, map, ...dependents] = screen.getAllByRole("combobox");
    expect(map).toBeEnabled();
    for (const el of dependents) expect(el).toBeDisabled();
  });

  it.each(VARIANTS)("%s: disables zones and utility while the map detail refetches (old map's zones cached)", (variant) => {
    renderSelector(variant, { ...LOADED, isMapDetailFetching: true }, FULL_VALUE);
    const [, , ...dependents] = screen.getAllByRole("combobox");
    for (const el of dependents) expect(el).toBeDisabled();
  });
});
