/**
 * The map page with a loadout: the utility chips and the loadout together are a strict
 * intersection (nothing in common = an empty board, never every lineup), and round mode
 * lists the pinned lineups in the order they were pinned.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { Lineup } from "@mygamingassistant/api-client/types/game";
import MapPage from "@/pages/MapPage";

const LINEUPS = ["a", "b", "c"].map((id) => ({ id, name: id })) as unknown as Lineup[];
const lineupQueries: { args: unknown; options: { skip?: boolean } }[] = [];

vi.mock("@mygamingassistant/api-client/store/gamesApi", () => ({
  useGetGamesQuery: () => ({ data: [{ slug: "cs2", name: "CS2" }] }),
  useGetMapDetailQuery: () => ({
    data: { name: "Mirage", slug: "mirage", zones: [], agents: [], minimap_url: null, utility_types: [], present_utility_type_slugs: [] },
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
}));
vi.mock("@mygamingassistant/api-client/store/lineupsApi", () => ({
  useGetLineupsQuery: (args: unknown, options: { skip?: boolean }) => {
    lineupQueries.push({ args, options });
    return { data: LINEUPS, isFetching: false };
  },
  useGetZoneDensityQuery: () => ({ data: {} }),
}));
vi.mock("@/hooks/useIsSuperuser", () => ({ useIsSuperuser: () => ({ isSuperuser: false }) }));
vi.mock("@/components/map/MapPageTopBar", () => ({ default: () => null }));
vi.mock("@/components/lineup/MapSpatialSidebar", () => ({ default: () => null }));
vi.mock("@/components/lineup/DesignKnobsPanel", () => ({ default: () => null }));
vi.mock("@/components/lineup/MapBoardBody", () => ({
  default: (p: { lineups: Lineup[] }) => <div data-testid="board">{p.lineups.map((l) => l.id).join(",")}</div>,
}));
vi.mock("@/pages/RoundMode", () => ({
  default: (p: { pinnedLineups: Lineup[] }) => <div data-testid="round">{p.pinnedLineups.map((l) => l.id).join(",")}</div>,
}));

function renderMapPage(query: string): void {
  const url = `/cs2/mirage${query}`;
  window.history.replaceState(null, "", url);
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/:gameSlug/:mapSlug" element={<MapPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  lineupQueries.length = 0;
});

describe("loadout and utility chips sharing nothing", () => {
  beforeEach(() => localStorage.setItem("mga.loadout.cs2.any", JSON.stringify(["smoke"])));

  it("shows an empty state naming the loadout instead of every lineup, and asks for none", () => {
    renderMapPage("?util=flash");
    expect(screen.getByText("Nothing in your loadout matches")).toBeInTheDocument();
    expect(screen.queryByTestId("board")).not.toBeInTheDocument();
    expect(lineupQueries.every((q) => q.options.skip === true)).toBe(true);
  });

  it("clears the loadout in one click and brings the board back", async () => {
    renderMapPage("?util=flash");
    fireEvent.click(screen.getByRole("button", { name: "Clear loadout" }));
    expect(await screen.findByTestId("board")).toBeInTheDocument();
    expect(screen.queryByText("Nothing in your loadout matches")).not.toBeInTheDocument();
    expect(localStorage.getItem("mga.loadout.cs2.any")).toBe("[]");
  });

  it("is not the empty state when the chips and the loadout overlap", () => {
    localStorage.setItem("mga.loadout.cs2.any", JSON.stringify(["smoke", "flash"]));
    renderMapPage("?util=flash");
    expect(screen.getByTestId("board")).toBeInTheDocument();
    expect(screen.queryByText("Nothing in your loadout matches")).not.toBeInTheDocument();
  });
});

describe("round mode order", () => {
  it("lists the pinned lineups in the order they were pinned, not the order the server sent", () => {
    localStorage.setItem(
      "mga.pins.cs2.mirage.any",
      JSON.stringify([{ lineup_id: "c", sort_order: 0 }, { lineup_id: "a", sort_order: 1 }]),
    );
    renderMapPage("?round=1");
    expect(screen.getByTestId("round")).toHaveTextContent("c,a");
  });
});
