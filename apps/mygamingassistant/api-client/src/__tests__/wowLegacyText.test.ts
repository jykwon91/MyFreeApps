import { describe, expect, it } from "vitest";
import legacyJson from "../wow/data/legacy/legacy.json";
import { LEGACY_COPY } from "../wow/data/legacy/legacyCopy";
import { decodeLegacy } from "../wow/lib/legacy/decodeLegacy";
import { legacyGridSize } from "../wow/lib/legacy/legacyGridSize";
import type { LegacyDataFile } from "../wow/types/legacy/legacyDataFile";

const { trees } = decodeLegacy(legacyJson as unknown as LegacyDataFile);

describe("the Legacy grid every tree shares", () => {
  it("is one more than the furthest node's column and row", () => {
    expect(legacyGridSize(trees)).toEqual({ cols: 4, rows: 4 });
  });

  it("follows the nodes, not a fixed size", () => {
    const [first] = trees;
    expect(legacyGridSize([{ ...first, nodes: [{ ...first.nodes[0], col: 6, row: 2 }] }])).toEqual({ cols: 7, rows: 3 });
  });
});

describe("the Legacy words both apps say", () => {
  it("count points in the singular and plural", () => {
    expect(LEGACY_COPY.challenges.points(1)).toBe("+1 point");
    expect(LEGACY_COPY.challenges.points(3)).toBe("+3 points");
  });

  it("name a rank, a gate and a tree's tab", () => {
    expect(LEGACY_COPY.rewards.rank(15)).toBe("Rank 15");
    expect(LEGACY_COPY.details.opensAfter(5, "Professions")).toBe("opens after 5 points in Professions");
    expect(LEGACY_COPY.treeTab("Professions", 3)).toBe("Professions (3)");
  });

  it("choose the earned note, the first reward's line, the placeholder's badge and the facts' separator", () => {
    expect(LEGACY_COPY.summary.earnedNote(0, 16)).toBe(LEGACY_COPY.summary.earnedNone);
    expect(LEGACY_COPY.summary.earnedNote(40, 16)).toBe(LEGACY_COPY.summary.earnedSpend(16));
    expect(LEGACY_COPY.summary.earnedNote(5, 16)).toBe(LEGACY_COPY.summary.earnedSpend(5));
    expect(LEGACY_COPY.summary.firstRewardLine(3)).toBe(LEGACY_COPY.summary.firstReward(3));
    expect(LEGACY_COPY.summary.firstRewardLine(null)).toBe(LEGACY_COPY.summary.noRewards);
    expect(LEGACY_COPY.placeholderCounter).toBe("?");
    expect(LEGACY_COPY.details.separator).toBe(" · ");
  });
});
