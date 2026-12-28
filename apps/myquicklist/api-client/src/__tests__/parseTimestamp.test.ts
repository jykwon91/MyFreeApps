import { describe, expect, it } from "vitest";
import { isNewerOrSame } from "../utils/isNewerOrSame";
import { parseTimestamp } from "../utils/parseTimestamp";
import { entryOf } from "./fixtures/quickListFixtures";

const AT_MS = Date.UTC(2026, 11, 27, 10, 0, 5, 123);

describe("parseTimestamp", () => {
  it("reads microseconds (cut to milliseconds) with a +00:00 offset, as Python sends them", () => {
    expect(parseTimestamp("2026-12-27T10:00:05.123456+00:00")).toBe(AT_MS);
  });

  it("reads a Z suffix, milliseconds or none", () => {
    expect(parseTimestamp("2026-12-27T10:00:05.123Z")).toBe(AT_MS);
    expect(parseTimestamp("2026-12-27T10:00:05Z")).toBe(AT_MS - 123);
  });

  it("applies another offset, and reads no zone as UTC", () => {
    expect(parseTimestamp("2026-12-27T12:00:05.123999+02:00")).toBe(AT_MS);
    expect(parseTimestamp("2026-12-27T10:00:05.123")).toBe(AT_MS);
  });

  it("is NaN for anything else", () => {
    expect(parseTimestamp("yesterday")).toBeNaN();
  });
});

describe("isNewerOrSame", () => {
  it("orders microsecond timestamps across zone spellings", () => {
    const cached = entryOf({ updated_at: "2026-12-27T10:00:05.123456+00:00" });
    expect(isNewerOrSame(entryOf({ updated_at: "2026-12-27T10:00:05.200Z" }), cached)).toBe(true);
    expect(isNewerOrSame(entryOf({ updated_at: "2026-12-27T10:00:04.999999+00:00" }), cached)).toBe(false);
  });

  it("lets the server's copy win when a time can't be read", () => {
    expect(isNewerOrSame(entryOf({ updated_at: "garbled" }), entryOf())).toBe(true);
  });
});
