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
vi.mock("@/components/map/MapPageTopBar", () => ({
  default: (p: { isSuperuser: boolean }) => <div data-testid="topbar" data-superuser={String(p.isSuperuser)} />,
}));
vi.mock("@/components/lineup/MapSpatialSidebar", () => ({
  default: (p: { isSuperuser: boolean }) => <div data-testid="sidebar" data-superuser={String(p.isSuperuser)} />,
}));
vi.mock("@/components/lineup/MapBoardBody", () => ({
  default: (p: { showOperatorOverlays: boolean }) => (
    <div data-testid="board" data-overlays={String(p.showOperatorOverlays)} />
  ),
}));
vi.mock("@/components/lineup/DesignKnobsPanel", () => ({ default: () => null }));

const LAUNCH_QUERY = "?frame_id=frame-1&instance_id=instance-1&platform=desktop";

function renderMapPage(query = ""): void {
  sessionStorage.clear();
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
  sessionStorage.clear();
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

  it("is hidden while a filter narrows the set", () => {
    renderMapPage("?side=side_a");
    expect(screen.queryByRole("link", { name: /Add the first lineup/ })).not.toBeInTheDocument();
  });

  it("is hidden while a zone filter narrows the set", () => {
    renderMapPage("?zone=a-site");
    expect(screen.queryByRole("link", { name: /Add the first lineup/ })).not.toBeInTheDocument();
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

describe("MapPage superuser write tools", () => {
  function expectSuperuser(expected: boolean): void {
    expect(screen.getByTestId("topbar")).toHaveAttribute("data-superuser", String(expected));
    expect(screen.getByTestId("sidebar")).toHaveAttribute("data-superuser", String(expected));
    expect(screen.getByTestId("board")).toHaveAttribute("data-overlays", String(expected));
  }

  it("are on for a signed-in superuser in full-auth mode", () => {
    renderMapPage();
    expectSuperuser(true);
  });

  it("are off on a serve-only build even for a signed-in superuser", () => {
    vi.stubEnv("VITE_SERVE_ONLY", "true");
    renderMapPage();
    expectSuperuser(false);
  });

  it("are off inside the Discord Activity", () => {
    renderMapPage(LAUNCH_QUERY);
    expectSuperuser(false);
  });
});
