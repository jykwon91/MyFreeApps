import { stripControlCharacters } from "../src/utils/stripControlCharacters";

describe("stripControlCharacters", () => {
  it("keeps tab, newline and carriage return, and ordinary text", () => {
    expect(stripControlCharacters("a\tb\nc\rd e \u00A0 \u00E9 \u{1F600}")).toBe("a\tb\nc\rd e \u00A0 \u00E9 \u{1F600}");
  });

  it("removes every other C0 control", () => {
    for (let code = 0; code <= 0x1f; code += 1) {
      const kept = code === 9 || code === 10 || code === 13;
      expect(stripControlCharacters(`a${String.fromCharCode(code)}b`)).toBe(kept ? `a${String.fromCharCode(code)}b` : "ab");
    }
  });

  it("removes DEL and every C1 control, which includes U+0085", () => {
    for (let code = 0x7f; code <= 0x9f; code += 1) expect(stripControlCharacters(`a${String.fromCharCode(code)}b`)).toBe("ab");
    expect(stripControlCharacters("a\u0085b")).toBe("ab");
  });

  it("leaves the characters either side of the ranges", () => {
    expect(stripControlCharacters("\u0020\u007E\u00A0")).toBe("\u0020\u007E\u00A0");
  });
});
