/**
 * Best gear remembers its settings and falls back to them for whatever the URL
 * doesn't carry, so switching PvP off or clearing the level has to be written to
 * the URL rather than left out of it.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import GearSettingsBar from "@/games/wow-forever/components/gear/GearSettingsBar";
import { useGearSettings } from "@/games/wow-forever/hooks/useGearSettings";
import { store } from "@/lib/store";
import { DEFAULT_GEAR_SETTINGS, GEAR_SETTINGS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/gear/gearSettings";
import type { GearSettings } from "@mygamingassistant/api-client/wow/types/gearSettings";

function Harness() {
  const [settings, update] = useGearSettings();
  return (
    <>
      <GearSettingsBar settings={settings} onChange={update} />
      <p data-testid="level">{settings.level ?? "none"}</p>
    </>
  );
}

const routers: ReturnType<typeof createBrowserRouter>[] = [];

function renderGear(saved: Partial<GearSettings> | null, url = "/wow-forever/gear") {
  if (saved) window.localStorage.setItem(GEAR_SETTINGS_STORAGE_KEY, JSON.stringify({ ...DEFAULT_GEAR_SETTINGS, ...saved }));
  window.history.replaceState(null, "", url);
  const router = createBrowserRouter([{ path: "/wow-forever/gear", element: <Harness /> }]);
  routers.push(router);
  render(
    <Provider store={store}>
      <RouterProvider router={router} />
    </Provider>,
  );
  act(() => {});
}

const pvp = () => screen.getByRole("checkbox", { name: /Include PvP gear/ });
const typeLevel = (value: string) => act(() => void fireEvent.change(screen.getByLabelText("Your level"), { target: { value } }));
const query = () => new URLSearchParams(window.location.search);
const savedSettings = () => JSON.parse(window.localStorage.getItem(GEAR_SETTINGS_STORAGE_KEY) ?? "null") as GearSettings;

describe("Best gear over saved settings", () => {
  afterEach(() => {
    routers.splice(0).forEach((router) => router.dispose());
    window.history.replaceState(null, "", "/");
    window.localStorage.clear();
  });

  it("switches off PvP that was saved on", () => {
    renderGear({ includePvp: true });
    expect(pvp()).toBeChecked();
    act(() => void fireEvent.click(pvp()));
    expect(pvp()).not.toBeChecked();
    expect(query().get("pvp")).toBe("0");
    expect(savedSettings().includePvp).toBe(false);
  });

  it("clears a saved level", () => {
    renderGear({ level: 30 });
    expect(screen.getByTestId("level")).toHaveTextContent("30");
    typeLevel("");
    expect(screen.getByTestId("level")).toHaveTextContent("none");
    expect(query().get("lvl")).toBe("");
    expect(savedSettings().level).toBeNull();
  });

  it("writes a link that says PvP is off and no level, whatever its reader saved", () => {
    renderGear(null);
    act(() => void fireEvent.click(pvp()));
    act(() => void fireEvent.click(pvp()));
    const shared = `${window.location.pathname}${window.location.search}`;
    routers.splice(0).forEach((router) => router.dispose());
    cleanup();

    renderGear({ includePvp: true, level: 30 }, shared);
    expect(pvp()).not.toBeChecked();
    expect(screen.getByTestId("level")).toHaveTextContent("none");
  });
});
