import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import LineupUpload from "../LineupUpload";

const GAMES = [
  { id: "g1", slug: "cs2", name: "CS2", side_a_label: "T", side_b_label: "CT" },
  { id: "g2", slug: "valorant", name: "Valorant", side_a_label: "Attack", side_b_label: "Defense" },
];
const MAPS = [{ id: "m1", slug: "mirage", name: "Mirage", minimap_url: null }];
const DETAIL = {
  zones: [{ id: "z1", slug: "a-site", name: "A Site" }],
  utility_types: [{ id: "u1", slug: "smoke", name: "smoke" }],
};

vi.mock("@/hooks/useLineupGames", () => ({ useLineupGames: () => ({ data: GAMES }) }));
vi.mock("@mygamingassistant/api-client/store/gamesApi", () => ({
  useGetMapsQuery: (slug: string) => ({ data: slug === "cs2" ? MAPS : undefined }),
  useGetMapDetailQuery: (args: { gameSlug: string; mapSlug: string }) => ({
    data: args.gameSlug === "cs2" && args.mapSlug === "mirage" ? DETAIL : undefined,
  }),
}));
vi.mock("@mygamingassistant/api-client/store/lineupsApi", () => ({
  useGetUploadUrlMutation: () => [vi.fn()],
  useCreateLineupMutation: () => [vi.fn(), { isLoading: false }],
}));

function renderPage(url: string) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <LineupUpload />
    </MemoryRouter>,
  );
}

describe("LineupUpload — game/map/zone/utility cascade", () => {
  it("starts empty with dependents disabled", () => {
    renderPage("/lineups/new");
    expect(screen.getByRole("combobox", { name: "Game" })).toHaveDisplayValue("Select game…");
    expect(screen.getByRole("combobox", { name: "Map" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Utility type" })).toBeDisabled();
  });

  it("preselects game and map from the ?game= and ?map= slugs", () => {
    renderPage("/lineups/new?game=cs2&map=mirage");
    expect(screen.getByRole("combobox", { name: "Game" })).toHaveDisplayValue("CS2");
    expect(screen.getByRole("combobox", { name: "Map" })).toHaveDisplayValue("Mirage");
    expect(screen.getByRole("combobox", { name: "Utility type" })).toBeEnabled();
  });

  it("clears map, zones and utility when the game changes", () => {
    renderPage("/lineups/new?game=cs2&map=mirage");
    fireEvent.change(screen.getByRole("combobox", { name: "Utility type" }), { target: { value: "u1" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Target zone (where it lands)" }), {
      target: { value: "z1" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Game" }), { target: { value: "g2" } });
    expect(screen.getByRole("combobox", { name: "Map" })).toHaveDisplayValue("Select map…");
    expect(screen.getByRole("combobox", { name: "Utility type" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Utility type" })).toHaveDisplayValue("Select utility…");
  });

  it("keeps the utility but clears zones when the map changes", () => {
    renderPage("/lineups/new?game=cs2&map=mirage");
    fireEvent.change(screen.getByRole("combobox", { name: "Utility type" }), { target: { value: "u1" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Stand zone (where you throw from)" }), {
      target: { value: "z1" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Map" }), { target: { value: "" } });
    expect(screen.getByRole("combobox", { name: "Stand zone (where you throw from)" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Utility type" })).toBeDisabled();
  });

  it("shows each required-field message on submit when nothing is chosen", async () => {
    renderPage("/lineups/new");
    fireEvent.submit(screen.getByRole("button", { name: /Save Lineup/ }).closest("form")!);
    await waitFor(() => expect(screen.getByText("Game is required")).toBeInTheDocument());
    for (const msg of [
      "Map is required",
      "Target zone is required",
      "Stand zone is required",
      "Utility type is required",
    ]) {
      expect(screen.getByText(msg)).toBeInTheDocument();
    }
  });

  it("drops a required-field message once the user fixes it", async () => {
    renderPage("/lineups/new");
    fireEvent.submit(screen.getByRole("button", { name: /Save Lineup/ }).closest("form")!);
    await waitFor(() => expect(screen.getByText("Game is required")).toBeInTheDocument());
    fireEvent.change(screen.getByRole("combobox", { name: "Game" }), { target: { value: "g1" } });
    await waitFor(() => expect(screen.queryByText("Game is required")).toBeNull());
  });
});
