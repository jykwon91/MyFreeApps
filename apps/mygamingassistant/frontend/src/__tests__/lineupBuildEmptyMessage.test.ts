import { describe, expect, it } from "vitest";
import { buildEmptyMessage } from "@/lib/lineup/buildEmptyMessage";

describe("buildEmptyMessage", () => {
  it("says no lineups yet when unfiltered", () => {
    expect(buildEmptyMessage("Mirage", "any", [])).toBe("No lineups on Mirage yet.");
  });

  it("names the side when only the side is filtered", () => {
    expect(buildEmptyMessage("Mirage", "side_a", [])).toBe("No T lineups on this map.");
    expect(buildEmptyMessage("Mirage", "side_b", [])).toBe("No CT lineups on this map.");
  });

  it("names the utilities when only utilities are filtered", () => {
    expect(buildEmptyMessage("Mirage", "any", ["smoke"])).toBe("No smoke lineups on this map.");
    expect(buildEmptyMessage("Mirage", "any", ["smoke", "flash"])).toBe("No smoke, flash lineups on this map.");
  });

  it("puts utilities before the side when both are filtered", () => {
    expect(buildEmptyMessage("Mirage", "side_b", ["smoke"])).toBe("No smoke CT lineups on this map.");
  });

  it("ignores an unrecognized side value", () => {
    expect(buildEmptyMessage("Mirage", "bogus", [])).toBe("No lineups on Mirage yet.");
  });
});
