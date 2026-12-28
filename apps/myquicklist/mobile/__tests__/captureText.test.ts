import { captureNotice } from "../src/utils/captureNotice";
import { fitToLimit } from "../src/utils/fitToLimit";
import { isFullSwipe } from "../src/utils/isFullSwipe";
import { restoreDraft } from "../src/utils/restoreDraft";
import { tagChoiceOf, tagOfChoice } from "../src/utils/tagChoice";

describe("fitToLimit", () => {
  it("keeps text that fits and cuts what doesn't, saying so", () => {
    expect(fitToLimit("abc", 3)).toEqual({ text: "abc", wasCut: false });
    expect(fitToLimit("abcd", 3)).toEqual({ text: "abc", wasCut: true });
  });

  it("never cuts an emoji in half", () => {
    // "🥛" is two UTF-16 units; the limit falls between them.
    expect(fitToLimit("ab🥛", 3)).toEqual({ text: "ab", wasCut: true });
    expect(fitToLimit("ab🥛c", 4)).toEqual({ text: "ab🥛", wasCut: true });
  });
});

describe("captureNotice", () => {
  it("says a paste was cut before how many are left, and nothing far from the limit", () => {
    expect(captureNotice(true, 0, "10,000")).toBe("Only the first 10,000 characters fit, so the rest of that paste was left out.");
    expect(captureNotice(false, 500, "10,000")).toBe("500 characters left.");
    expect(captureNotice(false, 501, "10,000")).toBeNull();
  });
});

describe("tag choices", () => {
  it("map no tag to the sheet's None and back", () => {
    expect(tagChoiceOf(null)).toBe("none");
    expect(tagOfChoice("none")).toBeNull();
    expect(tagOfChoice(tagChoiceOf("podcast"))).toBe("podcast");
  });
});

describe("restoreDraft", () => {
  it("puts failed words back, ahead of anything typed since, on their own line", () => {
    expect(restoreDraft("milk", "")).toBe("milk");
    expect(restoreDraft("milk", "eggs")).toBe("milk\neggs");
  });
});

describe("isFullSwipe", () => {
  it("deletes only past most of the row's width, and never before the row is measured", () => {
    expect(isFullSwipe(96, 400)).toBe(false);
    expect(isFullSwipe(240, 400)).toBe(true);
    expect(isFullSwipe(500, 0)).toBe(false);
  });
});
