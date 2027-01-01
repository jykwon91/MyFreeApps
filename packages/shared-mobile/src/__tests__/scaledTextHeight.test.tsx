import { scaledTextHeight } from "../utils/scaledTextHeight";

describe("scaledTextHeight", () => {
  it("is as tall as the line at the system text scale", () => {
    expect(scaledTextHeight(16, 1)).toBe(16);
    expect(scaledTextHeight(16, 1.3)).toBe(21);
    expect(scaledTextHeight(14, 2)).toBe(28);
  });
});
