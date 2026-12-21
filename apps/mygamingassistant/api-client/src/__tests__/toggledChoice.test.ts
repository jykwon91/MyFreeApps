import { describe, expect, it } from "vitest";
import { toggledChoice } from "../wow/lib/toggledChoice";

describe("toggledChoice", () => {
  const options = ["a", "b", "c"] as const;

  it("switches a value on or off, in the options' order, and ignores a value that is no option", () => {
    expect(toggledChoice(options, ["c"], "a")).toEqual(["a", "c"]);
    expect(toggledChoice(options, ["a", "c"], "a")).toEqual(["c"]);
    expect(toggledChoice(options, ["a"], "zzz")).toEqual(["a"]);
  });
});
