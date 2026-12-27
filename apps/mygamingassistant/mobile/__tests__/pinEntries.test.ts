import { parsePinEntries, pinnedIdsOf, pinsKey, withoutPin, withPins } from "../src/utils/pinEntries";

describe("pinsKey", () => {
  it("is the website's name for the pins of one game, map and side", () => {
    expect(pinsKey("cs2", "mirage", "side_b")).toBe("mga.pins.cs2.mirage.side_b");
  });
});

describe("parsePinEntries", () => {
  it("reads the saved entries as the website writes them", () => {
    expect(parsePinEntries('[{"lineup_id":"a","sort_order":0},{"lineup_id":"b","sort_order":1}]')).toEqual([
      { lineup_id: "a", sort_order: 0 },
      { lineup_id: "b", sort_order: 1 },
    ]);
  });

  it("leaves out what isn't an entry and a lineup saved twice", () => {
    expect(parsePinEntries('[{"lineup_id":"a","sort_order":0},{"lineup_id":7,"sort_order":1},"b",{"lineup_id":"a","sort_order":2}]')).toEqual([{ lineup_id: "a", sort_order: 0 }]);
  });

  it("is no pins when nothing is saved or what is saved isn't a list", () => {
    expect(parsePinEntries(null)).toEqual([]);
    expect(parsePinEntries("{")).toEqual([]);
    expect(parsePinEntries('{"lineup_id":"a"}')).toEqual([]);
  });
});

describe("pinnedIdsOf", () => {
  it("lists the lineups first pinned first, whatever order they were saved in", () => {
    expect(pinnedIdsOf([{ lineup_id: "b", sort_order: 1 }, { lineup_id: "a", sort_order: 0 }])).toEqual(["a", "b"]);
  });
});

describe("withPins", () => {
  it("adds lineups after the ones pinned, numbering them on, and keeps the place of one pinned already", () => {
    const next = withPins([{ lineup_id: "a", sort_order: 0 }], ["b", "a", "c"]);
    expect(next).toEqual([
      { lineup_id: "a", sort_order: 0 },
      { lineup_id: "b", sort_order: 1 },
      { lineup_id: "c", sort_order: 2 },
    ]);
  });
});

describe("withPins after a gap", () => {
  it("numbers a new pin past the highest order kept, so it can't sort ahead of a later pin", () => {
    const next = withPins([{ lineup_id: "a", sort_order: 0 }, { lineup_id: "c", sort_order: 5 }], ["d"]);
    expect(pinnedIdsOf(next)).toEqual(["a", "c", "d"]);
    expect(next[2].sort_order).toBe(6);
  });
});

describe("withoutPin", () => {
  it("takes one out and renumbers the rest", () => {
    const next = withoutPin(
      [
        { lineup_id: "a", sort_order: 0 },
        { lineup_id: "b", sort_order: 1 },
        { lineup_id: "c", sort_order: 2 },
      ],
      "b",
    );
    expect(next).toEqual([
      { lineup_id: "a", sort_order: 0 },
      { lineup_id: "c", sort_order: 1 },
    ]);
  });
});
