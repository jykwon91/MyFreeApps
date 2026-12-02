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

vi.mock("@mygamingassistant/api-client/store/gamesApi", () => ({
  useGetMapsQuery: () => ({ data: undefined }),
}));

vi.mock("@mygamingassistant/api-client/store/lineupPackagesApi", () => ({
  useGetLineupPackagesQuery: () => mockPackages(),
}));

vi.mock("@/components/game/CreatePackageDialog", () => ({ default: () => null }));
vi.mock("@/components/game/PackageRow", () => ({ default: () => null }));

import LineupPackages from "@/pages/LineupPackages";

beforeEach(() => {
  vi.clearAllMocks();
  mockGames.mockReturnValue({ data: [], isError: false, isFetching: false, refetch: refetchGames });
  mockPackages.mockReturnValue({
    data: [],
    isLoading: false,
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
      data: undefined,
      isLoading: false,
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
  });
});
