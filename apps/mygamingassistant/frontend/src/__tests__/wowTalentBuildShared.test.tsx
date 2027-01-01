/**
 * The talent build the URL keeps: a refused tap writes nothing (it used to append to or drop from the spend order
 * anyway, which made `?o=` invalid and hid the list), the share-link builder, and Reset's restore.
 *
 * Run: npm run test -- wowTalentBuildShared
 */
import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { useTalentBuild } from "@mygamingassistant/api-client/wow/hooks/useTalentBuild";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import { readTalentBuild } from "@mygamingassistant/api-client/wow/lib/talents/talentBuildParams";
import { talentBuildHref } from "@mygamingassistant/api-client/wow/lib/talents/talentBuildHref";
import type { TalentOrderEntry } from "@mygamingassistant/api-client/wow/types/talents/talentOrderEntry";
import { webPlatform } from "@/games/wow-forever/web/webPlatform";
import { talentTreesFixture } from "@/test/talentTreesFixture";

const TREES = talentTreesFixture();

configureWowPlatform(webPlatform);
afterEach(() => configureWowPlatform(webPlatform));

function render(search: string) {
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(MemoryRouter, { initialEntries: [`/wow-forever/talents/mage${search}`] }, children);
  return renderHook(() => ({ state: useTalentBuild(TREES), location: useLocation() }), { wrapper });
}

// Talent 0 maxed (5 points), talent 2 with 3: row 2 stands on row 1's five points.
const SPENT = "?b=2-503--&o=0000000000020202";
const MAXED = "?b=2-5--&o=0000000000";

describe("what a change says it did", () => {
  it("says the new rank and the points left for an add that went in", () => {
    const { result } = render("?b=2-1--&o=00&lvl=20");
    let said: unknown;
    act(() => {
      said = result.current.state.add(0, 0);
    });
    expect(said).toEqual({ ok: true, rank: 2, pointsLeft: 9 });
  });

  it("says why for one that was refused, and for a remove", () => {
    const { result } = render(SPENT);
    const said: unknown[] = [];
    act(() => {
      said.push(result.current.state.add(0, 3), result.current.state.remove(0, 0), result.current.state.remove(1, 0));
    });
    expect(said).toEqual([
      { ok: false, block: expect.objectContaining({ kind: expect.any(String) }) },
      { ok: false, block: { kind: "tier-above", tier: 1 } },
      { ok: false, block: { kind: "empty" } },
    ]);
  });
});

describe("a refused change writes nothing", () => {
  it("keeps ?o= valid when an add is refused for a closed row", () => {
    const { result } = render("?b=2-1--&o=00");
    act(() => result.current.state.add(0, 2));
    expect(result.current.location.search).toBe("?b=2-1--&o=00");
    expect(result.current.state.order).toEqual([[0, 0]]);
  });

  it("keeps ?o= valid when an add is refused for a maxed talent", () => {
    const { result } = render(MAXED);
    act(() => result.current.state.add(0, 0));
    expect(result.current.location.search).toBe(MAXED);
    expect(result.current.state.order).toHaveLength(5);
  });

  it("keeps ?o= valid when a remove is refused because a later row needs the point", () => {
    const { result } = render(SPENT);
    act(() => result.current.state.remove(0, 0));
    expect(result.current.location.search).toBe(SPENT);
    expect(result.current.state.order).toHaveLength(8);
  });

  it("still records an add that works", () => {
    const { result } = render("?b=2-1--&o=00");
    act(() => result.current.state.add(0, 0));
    expect(result.current.location.search).toBe("?b=2-2--&o=0000");
  });

  it("still starts the order from an empty build", () => {
    const { result } = render("");
    act(() => result.current.state.add(0, 0));
    expect(result.current.location.search).toBe("?b=2-1--&o=00");
  });

  it("doesn't start an order on an old ?b=-only link: it could never replay to that build", () => {
    const { result } = render("?b=2-1--");
    act(() => result.current.state.add(0, 0));
    expect(result.current.location.search).toBe("?b=2-2--");
    expect(result.current.state.order).toBeNull();
  });
});

describe("restore", () => {
  it("puts back the build, level and order a Reset took away", () => {
    const { result } = render("?b=2-503--&lvl=40&o=0000000000020202");
    const before = {
      build: result.current.state.build,
      level: result.current.state.level,
      order: result.current.state.order,
    };
    act(() => result.current.state.reset());
    expect(result.current.location.search).toBe("?lvl=40");
    act(() => result.current.state.restore(before));
    const restored = new URLSearchParams(result.current.location.search);
    expect(Object.fromEntries(restored)).toEqual({ b: "2-503--", lvl: "40", o: "0000000000020202" });
  });

  it("says it restored, and keeps points spent after the Reset rather than writing the old build over them", () => {
    const { result } = render("?b=2-503--&lvl=40&o=0000000000020202");
    const before = { build: result.current.state.build, level: result.current.state.level, order: result.current.state.order };
    act(() => result.current.state.reset());
    act(() => {
      result.current.state.add(1, 0);
    });
    const spentAfter = result.current.location.search;
    let restored: boolean | undefined;
    act(() => {
      restored = result.current.state.restore(before);
    });
    expect(restored).toBe(false);
    expect(result.current.location.search).toBe(spentAfter);
  });

  it("keeps a level changed after the Reset", () => {
    const { result } = render("?b=2-503--&lvl=40&o=0000000000020202");
    const before = { build: result.current.state.build, level: result.current.state.level, order: result.current.state.order };
    act(() => result.current.state.reset());
    act(() => result.current.state.setLevel(45));
    act(() => {
      result.current.state.restore(before);
    });
    expect(new URLSearchParams(result.current.location.search).get("lvl")).toBe("45");
    expect(result.current.state.build).toEqual(before.build.map((tree) => tree.map(() => 0)));
  });

  it("says it restored when nothing moved since the Reset", () => {
    const { result } = render("?b=2-503--&lvl=40&o=0000000000020202");
    const before = { build: result.current.state.build, level: result.current.state.level, order: result.current.state.order };
    act(() => result.current.state.reset());
    let restored: boolean | undefined;
    act(() => {
      restored = result.current.state.restore(before);
    });
    expect(restored).toBe(true);
  });
});

describe("talentBuildHref", () => {
  it("is the class page alone for an empty build", () => {
    expect(talentBuildHref("mage", [[0, 0, 0, 0, 0], [0], [0]], 60, null)).toBe("/wow-forever/talents/mage");
  });

  it("reads back as the same build, level and order", () => {
    const build = [[5, 0, 3, 0, 0], [0], [0]];
    const order: TalentOrderEntry[] = [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 2], [0, 2], [0, 2]];
    const href = talentBuildHref("mage", build, 40, order);
    expect(href.startsWith("/wow-forever/talents/mage?")).toBe(true);
    const read = readTalentBuild(new URLSearchParams(href.split("?")[1]), TREES);
    expect(read).toMatchObject({ build, level: 40, order, broken: false });
  });

  it("carries nothing of the page it is built on: no class or talent parameter", () => {
    const href = talentBuildHref("mage", [[1, 0, 0, 0, 0], [0], [0]], 60, null);
    expect(href).toBe("/wow-forever/talents/mage?b=2-1--");
    expect(href).not.toMatch(/talent=|class=/);
  });
});
