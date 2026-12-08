/**
 * Legacy shared pieces: the plan's URL builder, Try again re-running the load (it used to call reloadApp, which the
 * phone throws on), node labels and edge lines, and the challenge count in words.
 *
 * Run: npm run test -- wowLegacyShared
 */
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import legacyJson from "@mygamingassistant/api-client/wow/data/legacy/legacy.json";
import { useLegacy } from "@mygamingassistant/api-client/wow/hooks/useLegacy";
import { decodeLegacy } from "@mygamingassistant/api-client/wow/lib/legacy/decodeLegacy";
import { challengeCountText } from "@mygamingassistant/api-client/wow/lib/legacy/legacyChallengeCounts";
import { legacyPlanHref, readLegacyPlan } from "@mygamingassistant/api-client/wow/lib/legacy/legacyPlanParams";
import {
  legacyEdgeLines,
  legacyNodeLabel,
  legacyNodeState,
  legacyNodeValue,
} from "@mygamingassistant/api-client/wow/lib/legacy/legacyNodeLabels";
import { addRank, emptyPlan, isNodeOpen } from "@mygamingassistant/api-client/wow/lib/legacy/legacyRules";
import { configureWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { LegacyDataFile } from "@mygamingassistant/api-client/wow/types/legacy/legacyDataFile";
import { webPlatform } from "@/games/wow-forever/web/webPlatform";

const loadLegacy = vi.hoisted(() => vi.fn());
vi.mock("@mygamingassistant/api-client/wow/lib/legacy/loadLegacy", () => ({ loadLegacy }));

const data = decodeLegacy(legacyJson as unknown as LegacyDataFile);
const SYMBOLS = /[/?+→←↑↓]/;

beforeEach(() => loadLegacy.mockReset());
afterEach(() => configureWowPlatform(webPlatform));

describe("useLegacy", () => {
  it("runs the load again on retry, without reloading the app", async () => {
    const reload = vi.fn();
    configureWowPlatform({ ...webPlatform, reloadApp: reload });
    loadLegacy.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(data);
    const { result } = renderHook(() => useLegacy());
    await waitFor(() => expect(result.current.status).toBe("error"));
    const failed = result.current;
    if (failed.status !== "error") throw new Error("expected an error");
    act(() => failed.retry());
    await waitFor(() => expect(result.current.status).toBe("ready"));
    expect(loadLegacy).toHaveBeenCalledTimes(2);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe("legacyPlanHref", () => {
  it("is the planner alone for an empty plan", () => {
    expect(legacyPlanHref(emptyPlan(data.trees))).toBe("/wow-forever/legacy");
  });

  it("reads back as the same plan", () => {
    const plan = addRank(data.trees, emptyPlan(data.trees), data.cap, 0, 0);
    const href = legacyPlanHref(plan);
    expect(href).toMatch(/^\/wow-forever\/legacy\?b=1-/);
    const read = readLegacyPlan(new URLSearchParams(href.split("?")[1]), data);
    expect(read).toEqual({ plan, broken: false });
  });

  it("reads a broken code as an empty, broken plan", () => {
    expect(readLegacyPlan(new URLSearchParams("b=9-x"), data)).toEqual({ plan: emptyPlan(data.trees), broken: true });
  });
});

describe("legacy node words", () => {
  const tree = data.trees[0];
  const placeholder = tree.nodes.findIndex((n) => n.comingLater);
  const gated = tree.nodes.findIndex((n) => n.gate > 0 && !n.comingLater);
  const ranks = tree.nodes.map(() => 0);

  it("names the state of a node once, from the same rule the cell uses", () => {
    expect(legacyNodeState(tree.nodes[gated], 0, isNodeOpen(tree, ranks, gated))).toBe("locked");
    expect(legacyNodeState(tree.nodes[placeholder], 0, true)).toBe("coming later");
    expect(legacyNodeState(tree.nodes[0], tree.nodes[0].maxRanks, true)).toBe("maxed");
    expect(legacyNodeState(tree.nodes[0], 1, true)).toBe(tree.nodes[0].maxRanks === 1 ? "maxed" : "partly spent");
    expect(legacyNodeState(tree.nodes[0], 0, true)).toBe("open");
  });

  it("has labels with no symbols, and the rank only in the value", () => {
    const labels = tree.nodes.map((node, i) => legacyNodeLabel(node, legacyNodeState(node, 0, isNodeOpen(tree, ranks, i))));
    for (const label of labels) expect(label).not.toMatch(SYMBOLS);
    const node = tree.nodes[0];
    expect(legacyNodeLabel(node, "partly spent")).toBe(`${node.name}, partly spent`);
    expect(legacyNodeValue(node, 1)).toEqual({ min: 0, max: node.maxRanks, now: 1, text: `rank 1 of ${node.maxRanks}` });
    expect(legacyNodeValue(tree.nodes[placeholder], 0).text).toBe("ranks not known yet");
    expect(legacyNodeLabel(tree.nodes[placeholder], "coming later")).toBe("Coming in a future update, coming later");
  });

  it("gives one line per edge between known nodes", () => {
    const lines = legacyEdgeLines(tree);
    expect(lines).toHaveLength(tree.edges.length);
    const [from, to] = tree.edges[0];
    const a = tree.nodes.find((n) => n.id === from);
    const b = tree.nodes.find((n) => n.id === to);
    expect(lines[0]).toEqual({ from: { col: a?.col, row: a?.row }, to: { col: b?.col, row: b?.row }, dashed: Boolean(b?.comingLater) });
  });
});

describe("challengeCountText", () => {
  it("says the count in words", () => {
    expect(challengeCountText(4, 27)).toBe("4 of 27 done");
    expect(challengeCountText(0, 1)).toBe("0 of 1 done");
  });
});
