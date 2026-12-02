/**
 * PackageRow "Pin all": pins go under the package's own game, map and side, the key the map
 * page's round mode reads — whatever the packages page is filtered by.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Game, GameMap, LineupPackage } from "@mygamingassistant/api-client/types/game";

const GAME: Game = { id: "g-cs2", slug: "cs2", name: "CS2", kind: "lineups", side_a_label: "T", side_b_label: "CT" };
const MIRAGE: GameMap = { id: "m-mirage", slug: "mirage", name: "Mirage", minimap_url: null };
const ANCIENT: GameMap = { id: "m-ancient", slug: "ancient", name: "Ancient", minimap_url: null };
const PKG: LineupPackage = {
  id: "p1",
  name: "Mirage A execute",
  game_id: GAME.id,
  map_id: MIRAGE.id,
  side: "side_a",
  created_at: "2026-12-01T00:00:00Z",
  lineup_ids: ["l1", "l2"],
};

const mockMapsQuery = vi.fn();
const mockPinAll = vi.fn();

vi.mock("@mygamingassistant/api-client/store/gamesApi", () => ({
  useGetMapsQuery: (...args: unknown[]) => mockMapsQuery(...args),
}));

vi.mock("@mygamingassistant/api-client/store/lineupPackagesApi", () => ({
  usePatchLineupPackageMutation: () => [vi.fn(), { isLoading: false }],
  useDeleteLineupPackageMutation: () => [vi.fn(), { isLoading: false }],
  usePinAllLineupPackageMutation: () => [mockPinAll, { isLoading: false }],
}));

vi.mock("@platform/ui", () => ({ showError: vi.fn(), showSuccess: vi.fn() }));

import PackageRow from "@/components/game/PackageRow";
import { PIN_ALL_TITLE } from "@/constants/pinAll";

function storedPins(key: string): string[] {
  const raw = localStorage.getItem(key);
  return raw ? (JSON.parse(raw) as Array<{ lineup_id: string }>).map((entry) => entry.lineup_id) : [];
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mockPinAll.mockReturnValue({ unwrap: () => Promise.resolve({ lineup_ids: PKG.lineup_ids }) });
});

describe("PackageRow Pin all", () => {
  it("pins under the package's own game, map and side", async () => {
    mockMapsQuery.mockReturnValue({ data: [ANCIENT, MIRAGE] });
    render(<PackageRow game={GAME} pkg={PKG} />);

    fireEvent.click(screen.getByRole("button", { name: /Pin all/ }));

    await waitFor(() => expect(storedPins("mga.pins.cs2.mirage.side_a")).toEqual(["l1", "l2"]));
    expect(mockMapsQuery).toHaveBeenCalledWith("cs2");
    expect(mockPinAll).toHaveBeenCalledWith("p1");
  });

  it("pins a both-sides package under the map page's Both key", async () => {
    mockMapsQuery.mockReturnValue({ data: [MIRAGE] });
    render(<PackageRow game={GAME} pkg={{ ...PKG, side: "any" }} />);

    fireEvent.click(screen.getByRole("button", { name: /Pin all/ }));

    await waitFor(() => expect(storedPins("mga.pins.cs2.mirage.any")).toEqual(["l1", "l2"]));
  });

  it("says why it can't pin when the package's map isn't found", () => {
    mockMapsQuery.mockReturnValue({ data: [ANCIENT] });
    render(<PackageRow game={GAME} pkg={PKG} />);

    const button = screen.getByRole("button", { name: /Pin all/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", PIN_ALL_TITLE.failed);
    expect(screen.getByText(PIN_ALL_TITLE.failed)).toBeInTheDocument();
  });

  it("says why it can't pin when the maps don't load", () => {
    mockMapsQuery.mockReturnValue({ data: undefined, isError: true });
    render(<PackageRow game={GAME} pkg={PKG} />);

    const button = screen.getByRole("button", { name: /Pin all/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", PIN_ALL_TITLE.failed);
    expect(screen.getByText(PIN_ALL_TITLE.failed)).toBeInTheDocument();
  });

  it("still pins when a refetch fails but the map was already loaded", () => {
    mockMapsQuery.mockReturnValue({ data: [MIRAGE], isError: true });
    render(<PackageRow game={GAME} pkg={PKG} />);

    const button = screen.getByRole("button", { name: /Pin all/ });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("title", PIN_ALL_TITLE.ready);
    expect(screen.queryByText(PIN_ALL_TITLE.failed)).toBeNull();
  });

  it("says why it can't pin when the package's game isn't available", () => {
    mockMapsQuery.mockReturnValue({ data: undefined });
    render(<PackageRow game={null} pkg={PKG} />);

    const button = screen.getByRole("button", { name: /Pin all/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", PIN_ALL_TITLE.failed);
    expect(screen.getByText(PIN_ALL_TITLE.failed)).toBeInTheDocument();
  });

  it("waits for the package's map before it can pin", () => {
    mockMapsQuery.mockReturnValue({ data: undefined });
    render(<PackageRow game={GAME} pkg={PKG} />);

    const button = screen.getByRole("button", { name: /Pin all/ });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("title", PIN_ALL_TITLE.loading);
  });
});
