/**
 * The CS2 calibrate page keeps its map, resolution and section in the URL. A change
 * made before the previous one renders, or before the monitor's resolution comes back
 * from the desktop shell, must keep both (see wowFilterQuickChanges).
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LiveCs2Calibrate from "@/pages/LiveCs2Calibrate";

const monitor = vi.hoisted(() => ({ answer: (_: { width: number; height: number }) => {} }));

vi.mock("@/lib/tauri", () => ({
  isTauri: () => true,
  invokeTauri: () => new Promise((resolve) => (monitor.answer = resolve)),
}));
vi.mock("@mygamingassistant/api-client/store/gamesApi", () => ({
  useGetMapsQuery: () => ({ data: [{ slug: "mirage", name: "Mirage" }, { slug: "inferno", name: "Inferno" }] }),
  useGetMapDetailQuery: () => ({ data: undefined }),
}));
vi.mock("@/hooks/useCalibrationDraft", () => ({
  useCalibrationDraft: () => ({
    state: { draft: null, loaded: null, source: "bundled", isLoading: true, loadError: null },
    dirtySections: { region: false, zones: false, dots: false },
  }),
}));
vi.mock("@/lib/cv", () => ({ useCvState: () => ({ status: null }) }));

const routers: ReturnType<typeof createBrowserRouter>[] = [];

function renderCalibrate(url = "/live/cs2/calibrate") {
  window.history.replaceState(null, "", url);
  const router = createBrowserRouter([
    { path: "/live/cs2/calibrate", element: <LiveCs2Calibrate /> },
    { path: "/live/cs2/setup", element: <p>Setup</p> },
  ]);
  routers.push(router);
  render(<RouterProvider router={router} />);
  act(() => {});
  return router;
}

const pick = (label: string, value: string) => () => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (key: string) => () => fireEvent.keyDown(document, { key });
const atOnce = (...events: (() => void)[]) => act(() => events.forEach((event) => event()));
const detect = () => act(async () => monitor.answer({ width: 2560, height: 1440 }));
const query = () => Object.fromEntries(new URLSearchParams(window.location.search));

describe("CS2 calibrate page changed faster than it renders", () => {
  beforeEach(() => {
    monitor.answer = () => {};
  });
  afterEach(() => {
    routers.splice(0).forEach((router) => router.dispose());
    window.history.replaceState(null, "", "/");
  });

  it("keeps the map, resolution and section", () => {
    renderCalibrate();
    atOnce(pick("Map", "inferno"), pick("Resolution", "3840x2160"), press("2"));
    expect(query()).toEqual({ map: "inferno", res: "3840x2160", section: "zones" });
  });

  it("keeps what was changed while the monitor's resolution was being read", async () => {
    renderCalibrate();
    atOnce(pick("Map", "inferno"));
    atOnce(press("3"));
    await detect();
    expect(query()).toEqual({ map: "inferno", section: "dots", res: "2560x1440" });
  });

  it("keeps a resolution picked while the monitor's was being read", async () => {
    renderCalibrate();
    atOnce(pick("Resolution", "3840x2160"));
    await detect();
    expect(query()).toEqual({ res: "3840x2160" });
  });

  it("stays away when the page was left before the monitor answered", async () => {
    const router = renderCalibrate();
    await act(() => router.navigate("/live/cs2/setup"));
    await detect();
    expect(window.location.pathname).toBe("/live/cs2/setup");
    expect(query()).toEqual({});
  });
});
