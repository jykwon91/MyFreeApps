/** The Downrank calculator remembers +healing and +spell damage, each on its own. */
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { DOWNRANK_BONUS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/downrank/downrankConfig";
import { useDownrankSettings } from "@mygamingassistant/api-client/wow/hooks/useDownrankSettings";
import type { DownrankFamily } from "@mygamingassistant/api-client/wow/types/downrank/downrankFamily";

vi.mock("@mygamingassistant/api-client/wow/hooks/useSelectedCharacter", () => ({
  useSelectedCharacter: () => ({ slug: null, name: null, character: undefined }),
}));

const FAMILIES = [
  { id: "priest-heal", classId: "priest", kind: "heal", ranks: [] },
  { id: "priest-renew", classId: "priest", kind: "heal", ranks: [] },
  { id: "mage-frostbolt", classId: "mage", kind: "damage", ranks: [] },
] as unknown as readonly DownrankFamily[];

function renderSettings(query = "") {
  function wrapper({ children }: { children: ReactNode }) {
    return <MemoryRouter initialEntries={[`/wow-forever/downrank${query}`]}>{children}</MemoryRouter>;
  }
  return renderHook(() => ({ downrank: useDownrankSettings(FAMILIES), search: useLocation().search }), { wrapper });
}

const stored = (): unknown => JSON.parse(window.localStorage.getItem(DOWNRANK_BONUS_STORAGE_KEY) ?? "null");
const save = (value: unknown) => window.localStorage.setItem(DOWNRANK_BONUS_STORAGE_KEY, JSON.stringify(value));

describe("the saved downrank bonus", () => {
  afterEach(() => window.localStorage.clear());

  it("saves a typed bonus and fills it in on the next visit", () => {
    const first = renderSettings("?spell=priest-heal");
    act(() => first.result.current.downrank[1]({ bonus: 600 }));
    expect(stored()).toEqual({ heal: 600 });
    first.unmount();

    expect(renderSettings("?class=mage").result.current.downrank[0]).toMatchObject({ familyId: "mage-frostbolt", bonus: 0 });
    expect(renderSettings("?spell=priest-renew").result.current.downrank[0].bonus).toBe(600);
  });

  it("keeps healing and damage apart, also across a spell change on the page", () => {
    save({ heal: 600, damage: 250 });
    const { result } = renderSettings("?spell=priest-heal");
    expect(result.current.downrank[0].bonus).toBe(600);
    act(() => result.current.downrank[1]({ familyId: "mage-frostbolt" }));
    expect(result.current.downrank[0].bonus).toBe(250);
    act(() => result.current.downrank[1]({ bonus: 300 }));
    act(() => result.current.downrank[1]({ familyId: "priest-renew" }));
    expect(result.current.downrank[0].bonus).toBe(600);
    expect(stored()).toEqual({ heal: 600, damage: 300 });
  });

  it("never carries a URL's healing bonus over to a damage spell", () => {
    const { result } = renderSettings("?spell=priest-heal&bonus=900");
    act(() => result.current.downrank[1]({ familyId: "mage-frostbolt" }));
    expect(result.current.downrank[0].bonus).toBe(0);
  });

  it("lets the URL's bonus win, and saves nothing unless the bonus is typed", () => {
    save({ heal: 600 });
    const { result } = renderSettings("?spell=priest-heal&bonus=900");
    expect(result.current.downrank[0].bonus).toBe(900);
    act(() => result.current.downrank[1]({ level: 30 }));
    act(() => result.current.downrank[1]({ familyId: "priest-renew" }));
    expect(result.current.downrank[0].bonus).toBe(900);
    expect(result.current.search).toContain("bonus=900");
    expect(stored()).toEqual({ heal: 600 });
  });

  it("keeps a URL's bonus of 0 after another change, rather than filling in the saved one", () => {
    save({ heal: 600 });
    const { result } = renderSettings("?spell=priest-heal&bonus=0");
    act(() => result.current.downrank[1]({ level: 30 }));
    expect(result.current.downrank[0].bonus).toBe(0);
    expect(result.current.search).toContain("bonus=0");
  });

  it("a link shared with no bonus shows no bonus to someone with a saved one", () => {
    const sender = renderSettings("?spell=priest-heal&lvl=60");
    act(() => sender.result.current.downrank[1]({ bonus: 0 }));
    const shared = sender.result.current.search;
    sender.unmount();

    save({ heal: 600 });
    expect(renderSettings(shared).result.current.downrank[0].bonus).toBe(0);
  });

  it("remembers a bonus cleared to 0", () => {
    save({ heal: 600 });
    const { result } = renderSettings("?spell=priest-heal&lvl=60");
    expect(result.current.downrank[0].bonus).toBe(600);
    act(() => result.current.downrank[1]({ bonus: 0 }));
    expect(result.current.downrank[0].bonus).toBe(0);
    expect(stored()).toEqual({ heal: 0 });
  });

  it("ignores a stored value it can't read", () => {
    save({ heal: "lots", damage: 99999 });
    expect(renderSettings("?spell=priest-heal").result.current.downrank[0].bonus).toBe(0);
  });
});
