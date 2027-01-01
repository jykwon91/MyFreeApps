import { describe, expect, it } from "vitest";
import type { Lineup } from "../types/game";
import { pinnedLineupsInOrder } from "../utils/pinnedLineupsInOrder";

const lineup = (id: string): Lineup => ({ id }) as Lineup;
const LINEUPS = ["a", "b", "c"].map(lineup);

describe("pinnedLineupsInOrder", () => {
  it("lists the pinned lineups in the order pinned, not the order given", () => {
    expect(pinnedLineupsInOrder(LINEUPS, ["c", "a"]).map((l) => l.id)).toEqual(["c", "a"]);
    expect(pinnedLineupsInOrder(LINEUPS, ["b"])).toEqual([LINEUPS[1]]);
  });

  it("leaves out a pin whose lineup isn't among those given, and lists none for no pins", () => {
    expect(pinnedLineupsInOrder(LINEUPS.slice(0, 1), ["not-here", "a"]).map((l) => l.id)).toEqual(["a"]);
    expect(pinnedLineupsInOrder(LINEUPS, [])).toEqual([]);
  });
});
