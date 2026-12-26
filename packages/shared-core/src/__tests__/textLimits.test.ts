import { describe, expect, it } from "vitest";
import { characterCount } from "../utils/characterCount";
import { clipToLength } from "../utils/clipToLength";
import { limitTypedText } from "../utils/limitTypedText";
import { characterCounter } from "../utils/characterCounter";
import { textLength } from "../utils/textLength";
import { tooLongProblem } from "../utils/tooLongProblem";

// One emoji is two UTF-16 units but one code point, which is how the backend counts.
const EMOJI = "😀";

describe("textLength", () => {
  it("counts code points, not UTF-16 units", () => {
    expect(textLength("")).toBe(0);
    expect(textLength("abc")).toBe(3);
    expect(textLength(EMOJI.repeat(4))).toBe(4);
  });
});

describe("characterCounter", () => {
  it("is silent while the value is well within the limit", () => {
    expect(characterCounter("a".repeat(100), 5000)).toBeUndefined();
  });

  it("shows the count against the limit near it and over it", () => {
    expect(characterCounter("a".repeat(4500), 5000)).toBe("4,500 / 5,000");
    expect(characterCounter("a".repeat(5100), 5000)).toBe("5,100 / 5,000");
  });

  it("counts an emoji once", () => {
    expect(characterCounter(EMOJI.repeat(90), 100)).toBe("90 / 100");
  });
});

describe("characterCount", () => {
  it("always shows the count against the limit, from an empty value up", () => {
    expect(characterCount("", 200)).toBe("0 / 200");
    expect(characterCount("a".repeat(12), 200)).toBe("12 / 200");
    expect(characterCount("a".repeat(5100), 5000)).toBe("5,100 / 5,000");
  });

  it("counts an emoji once", () => {
    expect(characterCount(EMOJI.repeat(3), 100)).toBe("3 / 100");
  });
});

describe("tooLongProblem", () => {
  it("is silent at the limit and says the limit, never the count", () => {
    expect(tooLongProblem("a".repeat(200), 200)).toBeUndefined();
    expect(tooLongProblem("a".repeat(236), 200)).toBe("Keep this to 200 characters or fewer.");
  });

  it("gives the same message whatever the over-limit length, so a screen reader isn't re-told it", () => {
    expect(tooLongProblem("a".repeat(5100), 5000)).toBe("Keep this to 5,000 characters or fewer.");
    expect(tooLongProblem("a".repeat(5101), 5000)).toBe(tooLongProblem("a".repeat(5100), 5000));
  });

  it("counts an emoji once, as the backend does", () => {
    expect(EMOJI.length).toBe(2);
    expect(tooLongProblem(EMOJI.repeat(200), 200)).toBeUndefined();
    expect(tooLongProblem(EMOJI.repeat(201), 200)).toBe("Keep this to 200 characters or fewer.");
  });
});

describe("clipToLength", () => {
  it("cuts to a number of code points, never through an emoji", () => {
    expect(clipToLength(EMOJI.repeat(5), 3)).toBe(EMOJI.repeat(3));
    expect(clipToLength(`a${EMOJI}b`, 2)).toBe(`a${EMOJI}`);
    expect(clipToLength("abcdef", 4)).toBe("abcd");
  });

  it("counts code points: a lone surrogate is one, a ZWJ sequence is its parts", () => {
    const lone = "\ud83d";
    expect(clipToLength(`${lone}ab`, 2)).toBe(`${lone}a`);
    const family = "👨\u200d👩\u200d👧";
    expect(textLength(family)).toBe(5);
    expect(clipToLength(`${family}x`, 3)).toBe("👨\u200d👩");
  });

  it("floors a fractional limit and treats a negative one as zero", () => {
    expect(clipToLength("abcdef", 2.9)).toBe("ab");
    expect(clipToLength("abcdef", -3)).toBe("");
  });

  it("returns text within the limit untouched, and an empty one for a limit of zero", () => {
    expect(clipToLength(EMOJI.repeat(3), 3)).toBe(EMOJI.repeat(3));
    expect(clipToLength("", 3)).toBe("");
    expect(clipToLength("abc", 0)).toBe("");
  });
});

describe("limitTypedText", () => {
  const full = "a".repeat(10);

  it("keeps text that fits", () => {
    expect(limitTypedText("abc", "abcd", 10)).toBe("abcd");
    expect(limitTypedText(full, "a".repeat(9), 10)).toBe("a".repeat(9));
  });

  it("refuses a character typed in the middle of a full box, so the end is never deleted", () => {
    expect(limitTypedText(full, `${"a".repeat(5)}X${"a".repeat(5)}`, 10)).toBe(full);
  });

  it("refuses a keyboard's longer candidate in a full box, keeping what was typed", () => {
    expect(limitTypedText(EMOJI.repeat(10), EMOJI.repeat(11), 10)).toBe(EMOJI.repeat(10));
  });

  it("cuts a paste into a box that has room", () => {
    expect(limitTypedText("abcde", "abcde" + "x".repeat(20), 10)).toBe("abcdexxxxx");
    expect(limitTypedText("", EMOJI.repeat(12), 10)).toBe(EMOJI.repeat(10));
  });
});
