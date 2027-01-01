import { describe, expect, it } from "vitest";
import { isResetState } from "../wow/lib/talents/isResetState";
const EMPTY = [[0, 0], [0]];
const SPENT = [[1, 0], [0]];

describe("isResetState", () => {
  it("is true for an empty build at the level with no order, or an empty order", () => {
    expect(isResetState({ build: EMPTY, level: 40, order: [] }, 40)).toBe(true);
    expect(isResetState({ build: EMPTY, level: 40, order: null }, 40)).toBe(true);
  });

  it("is false once a point is spent, the order grew or the level moved", () => {
    expect(isResetState({ build: SPENT, level: 40, order: [[0, 0]] }, 40)).toBe(false);
    expect(isResetState({ build: EMPTY, level: 40, order: [[0, 0]] }, 40)).toBe(false);
    expect(isResetState({ build: EMPTY, level: 41, order: [] }, 40)).toBe(false);
  });
});
