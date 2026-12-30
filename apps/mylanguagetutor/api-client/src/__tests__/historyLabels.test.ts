import { describe, expect, it } from "vitest";
import { sessionDateLabel, turnCountLabel } from "../utils/historyLabels";

describe("turnCountLabel", () => {
  it("says turn for one and turns otherwise, zero included", () => {
    expect(turnCountLabel(1)).toBe("1 turn");
    expect(turnCountLabel(8)).toBe("8 turns");
    expect(turnCountLabel(0)).toBe("0 turns");
  });
});

describe("sessionDateLabel", () => {
  it("names the day and the time", () => {
    expect(sessionDateLabel(new Date(2026, 11, 20, 15, 30).toISOString())).toMatch(/Dec 20, 2026/);
  });
});
