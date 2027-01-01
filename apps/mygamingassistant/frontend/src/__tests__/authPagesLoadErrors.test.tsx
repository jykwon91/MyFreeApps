/**
 * The auth-only Review and ZoneEditPage pages: a failed load says what failed and offers
 * Try again (no "Please refresh" dead end, which has no way out inside the Discord Activity).
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPending = vi.fn();
const mockMapDetail = vi.fn();
const refetchPending = vi.fn();
const refetchMap = vi.fn();

vi.mock("@mygamingassistant/api-client/store/lineupsApi", () => ({
  useGetPendingLineupsQuery: () => mockPending(),
  useBulkAcceptLineupsMutation: () => [vi.fn(), { isLoading: false }],
}));
vi.mock("@mygamingassistant/api-client/store/gamesApi", () => ({
  useGetGamesQuery: () => ({ data: [] }),
  useGetMapDetailQuery: () => mockMapDetail(),
  useBulkUpdateMapZonesMutation: () => [vi.fn(), { isLoading: false }],
}));
vi.mock("@/hooks/useZoneEditorDraft", () => ({
  useZoneEditorDraft: () => ({ ready: true, isDirty: false, zones: {} }),
}));

import Review from "@/pages/Review";
import ZoneEditPage from "@/pages/ZoneEditPage";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Review load failure", () => {
  it("offers to retry the pending lineups", () => {
    mockPending.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      isFetching: false,
      refetch: refetchPending,
    });
    render(<Review />);

    expect(screen.getByText("Couldn't load pending lineups.")).toBeInTheDocument();
    expect(screen.queryByText(/Please refresh/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetchPending).toHaveBeenCalledOnce();
  });
});

describe("ZoneEditPage load failure", () => {
  it("offers to retry the map", () => {
    mockMapDetail.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      isFetching: false,
      refetch: refetchMap,
    });
    const router = createMemoryRouter(
      [{ path: "/:gameSlug/:mapSlug/zones/edit", element: <ZoneEditPage /> }],
      { initialEntries: ["/cs2/mirage/zones/edit"] },
    );
    render(<RouterProvider router={router} />);

    expect(screen.getByText("Couldn't load this map.")).toBeInTheDocument();
    expect(screen.queryByText(/Please refresh/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetchMap).toHaveBeenCalledOnce();
  });
});
