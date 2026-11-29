import { screenOfSegments } from "../utils/screenOfSegments";

describe("screenOfSegments", () => {
  it.each([
    [["(tabs)", "invite", "[token]"], "/invite/[token]"],
    [["(app)", "(tabs)"], "/"],
    [[], "/"],
    [["recipes", "[id]", "edit"], "/recipes/[id]/edit"],
    [["[...rest]"], "/[...rest]"],
  ])("%j is %s", (segments, screen) => {
    expect(screenOfSegments(segments)).toBe(screen);
  });
});
