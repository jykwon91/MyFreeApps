/**
 * Spoken and shown talent words: no symbols a screen reader would read out, the rank said once, and the
 * "row N opens at" line.
 *
 * Run: npm run test -- wowTalentWords
 */
import { describe, expect, it } from "vitest";
import { talentBlockMessage } from "@mygamingassistant/api-client/wow/lib/talents/talentBlockMessage";
import { talentCellLabel, talentCellValue } from "@mygamingassistant/api-client/wow/lib/talents/talentCellLabel";
import { talentChangeMessage, talentRefusedMessage } from "@mygamingassistant/api-client/wow/lib/talents/talentMessages";
import { treeSplitLabels } from "@mygamingassistant/api-client/wow/lib/talents/treeSplitLabels";
import { treeTierLine } from "@mygamingassistant/api-client/wow/lib/talents/treeTierLine";
import { addBlock } from "@mygamingassistant/api-client/wow/lib/talents/talentRules";
import { talentTreesFixture } from "@/test/talentTreesFixture";

const TREES = talentTreesFixture();
const [FIRST] = TREES;
const SYMBOLS = /[/?+→←↑↓]/;

describe("talentCellLabel", () => {
  const talent = FIRST.talents[2];

  it("says the state in words and never the rank", () => {
    expect(talentCellLabel(talent, "open", {})).toBe("Talent 12");
    expect(talentCellLabel(talent, "partial", {})).toBe("Talent 12");
    expect(talentCellLabel(talent, "maxed", {})).toBe("Talent 12, all ranks taken");
    expect(talentCellLabel(talent, "locked", { blocked: "Needs 5 points in First first." })).toBe(
      "Talent 12, not open yet: Needs 5 points in First first",
    );
    expect(talentCellLabel(talent, "locked", {})).toBe("Talent 12, not open yet");
  });

  it("adds the Forever change and the pick", () => {
    expect(talentCellLabel({ ...talent, newInForever: true }, "open", { compare: true })).toBe("Talent 12, new in Forever");
    expect(talentCellLabel(talent, "open", { compare: true })).toBe("Talent 12, changed in Forever");
    expect(talentCellLabel(talent, "open", { picked: true })).toBe("Talent 12, picked");
  });

  it("has no symbol in any block message it can carry", () => {
    const build = TREES.map((tree) => tree.talents.map(() => 0));
    const block = addBlock(TREES, build, 0, 3, 60);
    expect(block).not.toBeNull();
    if (!block) return;
    const label = talentCellLabel(FIRST.talents[3], "locked", { blocked: talentBlockMessage(block, FIRST) });
    expect(label).not.toMatch(SYMBOLS);
  });

  it("puts the rank in the value alone", () => {
    expect(talentCellValue(2, 5)).toEqual({ min: 0, max: 5, now: 2, text: "rank 2 of 5" });
  });
});

describe("treeTierLine", () => {
  const empty = [0, 0, 0, 0, 0];

  it("names the first row still closed and how many points it needs", () => {
    expect(treeTierLine(FIRST, empty)).toBe("Row 2 opens at 5 points in First (5 more)");
    expect(treeTierLine(FIRST, [3, 1, 0, 0, 0])).toBe("Row 2 opens at 5 points in First (1 more)");
  });

  it("moves on to the next closed row once one opens", () => {
    expect(treeTierLine(FIRST, [5, 0, 0, 0, 0])).toBe("Row 3 opens at 10 points in First (5 more)");
  });

  it("says every row is open when none is closed", () => {
    expect(treeTierLine(FIRST, [5, 5, 0, 0, 0])).toBe("Every row is open");
  });
});

describe("treeSplitLabels", () => {
  it("shows each tree's points and says them in words", () => {
    expect(treeSplitLabels(TREES, [[5, 0, 3, 0, 0], [0], [2]])).toEqual([
      { shown: "First 8", spoken: "First, 8 points" },
      { shown: "Second 0", spoken: "Second, 0 points" },
      { shown: "Third 2", spoken: "Third, 2 points" },
    ]);
  });
});

describe("talentChangeMessage / talentRefusedMessage", () => {
  it("says the new rank and the points left", () => {
    expect(talentChangeMessage("Talent 12", 3, 5, 18)).toBe("Talent 12, rank 3 of 5. 18 points left.");
    expect(talentChangeMessage("Talent 12", 0, 5, 1)).toBe("Talent 12, rank 0 of 5. 1 point left.");
    expect(talentChangeMessage("Talent 12", 3, 5, 18)).toContain(talentCellValue(3, 5).text);
  });

  it("says why a change was refused", () => {
    expect(talentRefusedMessage("add", { kind: "tier", pointsNeeded: 5 }, FIRST)).toBe("Can't add a point. Needs 5 points more in First first.");
    expect(talentRefusedMessage("remove", { kind: "dependent", talentIndex: 3 }, FIRST)).toBe(
      "Can't take a point out. Talent 13 needs these points. Take points out of it first.",
    );
    expect(talentRefusedMessage("add", { kind: "maxed" }, FIRST)).not.toMatch(SYMBOLS);
  });
});
