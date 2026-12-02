/**
 * LineupPackages load failures: a failed games or packages request says so with a Try again
 * button, so a row's Pin all is never left disabled with no reason on the page.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGames = vi.fn();
const mockPackages = vi.fn();
const refetchGames = vi.fn();
const refetchPackages = vi.fn();

vi.mock("@/hooks/useLineupGames", () => ({ useLineupGames: () => mockGames() }));

const mockMaps = vi.fn();
vi.mock("@mygamingassistant/api-client/store/gamesApi", () => ({
  useGetMapsQuery: () => mockMaps(),
}));

vi.mock("@mygamingassistant/api-client/store/lineupPackagesApi", () => ({
  useGetLineupPackagesQuery: () => mockPackages(),
}));

vi.mock("@/components/game/CreatePackageDialog", () => ({ default: () => null }));
const packageRowProps = vi.fn();
vi.mock("@/components/game/PackageRow", () => ({
  default: (props: unknown) => {
    packageRowProps(props);
    return null;
  },
}));

import LineupPackages from "@/pages/LineupPackages";
import { MAPS_LOADING_LABEL } from "@/constants/packagesLoadErrors";

const GAME = { id: "g-cs2", slug: "cs2", name: "CS2", kind: "lineups", side_a_label: "T", side_b_label: "CT" };
const PKG = {
  id: "p1",
  name: "Mirage A execute",
  game_id: "g-cs2",
  map_id: "m-mirage",
  side: "side_a",
  created_at: "2026-12-01T00:00:00Z",
  lineup_ids: ["l1"],
};
const EMPTY_STATE = /No packages yet/;

beforeEach(() => {
  vi.clearAllMocks();
  mockMaps.mockReturnValue({ data: undefined, currentData: undefined });
  mockGames.mockReturnValue({ data: [], isError: false, isFetching: false, refetch: refetchGames });
  mockPackages.mockReturnValue({
    currentData: [],
    isError: false,
    isFetching: false,
    refetch: refetchPackages,
  });
});

describe("LineupPackages load failures", () => {
  it("offers to retry when the games don't load", () => {
    mockGames.mockReturnValue({ data: undefined, isError: true, isFetching: false, refetch: refetchGames });
    render(<LineupPackages />);

    expect(screen.getByText("Couldn't load games.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetchGames).toHaveBeenCalledOnce();
  });

  it("offers to retry when the packages don't load", () => {
    mockPackages.mockReturnValue({
      currentData: undefined,
      isError: true,
      isFetching: false,
      refetch: refetchPackages,
    });
    render(<LineupPackages />);

    expect(screen.getByText("Couldn't load packages.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetchPackages).toHaveBeenCalledOnce();
  });

  it("shows no error when both load", () => {
    render(<LineupPackages />);

    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(screen.getByText(EMPTY_STATE)).toBeInTheDocument();
  });

  it("shows one banner that retries both when games and packages fail", () => {
    mockGames.mockReturnValue({ data: undefined, isError: true, isFetching: false, refetch: refetchGames });
    mockPackages.mockReturnValue({
      currentData: undefined,
      isError: true,
      isFetching: false,
      refetch: refetchPackages,
    });
    render(<LineupPackages />);

    expect(screen.getByText("Couldn't load games or packages.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetchGames).toHaveBeenCalledOnce();
    expect(refetchPackages).toHaveBeenCalledOnce();
  });

  it("shows the skeleton, not the empty state, while a retry is in flight", () => {
    mockPackages.mockReturnValue({
      currentData: undefined,
      isError: false,
      isFetching: true,
      refetch: refetchPackages,
    });
    const { container } = render(<LineupPackages />);

    expect(screen.queryByText(EMPTY_STATE)).toBeNull();
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(2);
  });

  it("shows no games error when a refetch fails but the games are still there", () => {
    mockGames.mockReturnValue({ data: [GAME], isError: true, isFetching: false, refetch: refetchGames });
    render(<LineupPackages />);

    expect(screen.queryByText("Couldn't load games.")).toBeNull();
  });

  it("shows the error, not the last filter's packages, when a new filter fails", () => {
    mockPackages.mockReturnValue({
      data: [PKG],
      currentData: undefined,
      isError: true,
      isFetching: false,
      refetch: refetchPackages,
    });
    render(<LineupPackages />);

    expect(screen.getByText("Couldn't load packages.")).toBeInTheDocument();
    expect(packageRowProps).not.toHaveBeenCalled();
  });

  it("shows the skeleton, not the last filter's packages, while a new filter loads", () => {
    mockPackages.mockReturnValue({
      data: [PKG],
      currentData: undefined,
      isError: false,
      isFetching: true,
      refetch: refetchPackages,
    });
    const { container } = render(<LineupPackages />);

    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(2);
    expect(packageRowProps).not.toHaveBeenCalled();
  });

  it("tells rows their game is unavailable when the games fail", () => {
    mockPackages.mockReturnValue({ currentData: [PKG], isError: false, isFetching: false, refetch: refetchPackages });
    mockGames.mockReturnValue({ data: undefined, isError: true, isFetching: false, refetch: refetchGames });
    render(<LineupPackages />);

    expect(packageRowProps).toHaveBeenLastCalledWith(expect.objectContaining({ game: null }));
  });

  it("tells a row its game is unavailable only once the games have loaded", () => {
    mockPackages.mockReturnValue({ currentData: [PKG], isError: false, isFetching: false, refetch: refetchPackages });

    mockGames.mockReturnValue({ data: undefined, isError: false, isFetching: true, refetch: refetchGames });
    const { unmount } = render(<LineupPackages />);
    expect(packageRowProps).toHaveBeenLastCalledWith(expect.objectContaining({ game: undefined }));
    unmount();

    mockGames.mockReturnValue({ data: [], isError: false, isFetching: false, refetch: refetchGames });
    render(<LineupPackages />);
    expect(packageRowProps).toHaveBeenLastCalledWith(expect.objectContaining({ game: null }));
  });

  it("never offers the last game's maps while the picked game's maps load", () => {
    const valorant = { ...GAME, id: "g-val", slug: "valorant", name: "VALORANT" };
    mockGames.mockReturnValue({ data: [GAME, valorant], isError: false, isFetching: false, refetch: refetchGames });
    mockMaps.mockReturnValue({
      data: [{ id: "m-mirage", slug: "mirage", name: "Mirage", minimap_url: null }],
      currentData: undefined,
    });
    render(<LineupPackages />);

    fireEvent.change(screen.getByLabelText("Game"), { target: { value: "g-val" } });

    expect(screen.queryByRole("option", { name: "Mirage" })).toBeNull();
    expect(screen.getByRole("option", { name: MAPS_LOADING_LABEL })).toBeInTheDocument();
  });

  it("offers to retry when the picked game's maps don't load", () => {
    const refetchMaps = vi.fn();
    mockGames.mockReturnValue({ data: [GAME], isError: false, isFetching: false, refetch: refetchGames });
    mockMaps.mockReturnValue({ currentData: undefined, isError: true, isFetching: false, refetch: refetchMaps });
    render(<LineupPackages />);

    fireEvent.change(screen.getByLabelText("Game"), { target: { value: GAME.id } });

    expect(screen.getByLabelText("Map")).toBeDisabled();
    expect(screen.getByText("Couldn't load this game's maps.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetchMaps).toHaveBeenCalledOnce();
  });

  it("shows one banner that retries both when the maps and the packages fail", () => {
    const refetchMaps = vi.fn();
    mockGames.mockReturnValue({ data: [GAME], isError: false, isFetching: false, refetch: refetchGames });
    mockMaps.mockReturnValue({ currentData: undefined, isError: true, isFetching: false, refetch: refetchMaps });
    mockPackages.mockReturnValue({
      currentData: undefined,
      isError: true,
      isFetching: false,
      refetch: refetchPackages,
    });
    render(<LineupPackages />);

    fireEvent.change(screen.getByLabelText("Game"), { target: { value: GAME.id } });

    expect(screen.getByText("Couldn't load this game's maps or packages.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetchMaps).toHaveBeenCalledOnce();
    expect(refetchPackages).toHaveBeenCalledOnce();
    expect(refetchGames).not.toHaveBeenCalled();
  });
});
