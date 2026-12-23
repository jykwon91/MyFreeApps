import { segmentScrollTarget } from "../utils/segmentScrollTarget";

const VIEW = { offset: 0, width: 300 };

describe("segmentScrollTarget", () => {
  it("leaves a tab that is fully showing where it is", () => {
    expect(segmentScrollTarget({ x: 100, width: 80 }, VIEW, 600, 4)).toBeNull();
  });

  it("brings a tab cut off on the right in, ending a margin short of the edge", () => {
    expect(segmentScrollTarget({ x: 250, width: 120 }, VIEW, 600, 4)).toBe(250 + 120 + 4 - 300);
  });

  it("brings a tab cut off on the left in, a margin from the edge", () => {
    expect(segmentScrollTarget({ x: 50, width: 80 }, { offset: 200, width: 300 }, 600, 4)).toBe(46);
  });

  it("never scrolls before the start or past the end of the row", () => {
    expect(segmentScrollTarget({ x: 2, width: 80 }, { offset: 100, width: 300 }, 600, 4)).toBe(0);
    expect(segmentScrollTarget({ x: 500, width: 100 }, VIEW, 600, 40)).toBe(300);
  });

  it("lines a tab wider than the row up by its start, so its label begins in view", () => {
    expect(segmentScrollTarget({ x: 250, width: 320 }, VIEW, 900, 4)).toBe(246);
    expect(segmentScrollTarget({ x: 250, width: 293 }, VIEW, 900, 4)).toBe(246);
  });

  it("still ends a tab that just fits a margin short of the edge", () => {
    expect(segmentScrollTarget({ x: 250, width: 292 - 1 }, VIEW, 900, 4)).toBe(250 + 291 + 4 - 300);
  });

  it("counts a tab that ends exactly at the edge as showing", () => {
    expect(segmentScrollTarget({ x: 220, width: 80 }, VIEW, 600, 4)).toBeNull();
  });
});
