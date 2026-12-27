import { pinnedLineupsInOrder } from "../src/utils/pinnedLineupsInOrder";
import { LINEUPS } from "../test-support/gameFixtures";

describe("pinnedLineupsInOrder", () => {
  it("lists the pinned lineups in the order pinned, not the order the server sent them", () => {
    const [first, second, third] = LINEUPS;
    expect(pinnedLineupsInOrder(LINEUPS, [third.id, first.id]).map((lineup) => lineup.id)).toEqual([third.id, first.id]);
    expect(pinnedLineupsInOrder(LINEUPS, [second.id])).toEqual([second]);
  });

  it("leaves out a pin whose lineup isn't among those given, and lists none for no pins", () => {
    expect(pinnedLineupsInOrder(LINEUPS.slice(0, 1), ["not-here", LINEUPS[0].id]).map((lineup) => lineup.id)).toEqual([LINEUPS[0].id]);
    expect(pinnedLineupsInOrder(LINEUPS, [])).toEqual([]);
  });
});
