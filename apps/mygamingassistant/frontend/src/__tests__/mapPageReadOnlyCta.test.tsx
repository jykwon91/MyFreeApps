/**
 * The empty-map "Add the first lineup" CTA on the map page links to
 * /lineups/new, which redirects home in read-only sessions (lib/readOnly.ts:
 * serve-only build, Discord Activity). It must show only in full-auth mode.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { __resetDiscordLaunchForTests } from "@platform/ui/discord-activity/launchParams";
import MapPage from "@/pages/MapPage";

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
  useGetLineupsQuery: () => ({ data: [], isFetching: false }),
  useGetZoneDensityQuery: () => ({ data: {} }),
}));
vi.mock("@/hooks/useIsSuperuser", () => ({ useIsSuperuser: () => ({ isSuperuser: true }) }));
vi.mock("@/components/map/MapPageTopBar", () => ({ default: () => null }));
vi.mock("@/components/lineup/MapSpatialSidebar", () => ({ default: () => null }));
vi.mock("@/components/lineup/MapBoardBody", () => ({ default: () => null }));
vi.mock("@/components/lineup/DesignKnobsPanel", () => ({ default: () => null }));

const LAUNCH_QUERY = "?frame_id=frame-1&instance_id=instance-1&platform=desktop";

function renderMapPage(query = ""): void {
  const url = `/cs2/mirage${query}`;
  window.history.replaceState(null, "", url);
  __resetDiscordLaunchForTests();
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/:gameSlug/:mapSlug" element={<MapPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState(null, "", "/");
  __resetDiscordLaunchForTests();
});

describe("MapPage empty-map Add lineup CTA", () => {
  it("is offered in full-auth mode (operator)", () => {
    renderMapPage();
    expect(screen.getByRole("link", { name: /Add the first lineup for Mirage/ })).toHaveAttribute(
      "href",
      "/lineups/new?game=cs2&map=mirage",
    );
  });

  it("is hidden on a serve-only build", () => {
    vi.stubEnv("VITE_SERVE_ONLY", "true");
    renderMapPage();
    expect(screen.queryByRole("link", { name: /Add the first lineup/ })).not.toBeInTheDocument();
  });

  it("is hidden inside the Discord Activity", () => {
    renderMapPage(LAUNCH_QUERY);
    expect(screen.queryByRole("link", { name: /Add the first lineup/ })).not.toBeInTheDocument();
  });
});
