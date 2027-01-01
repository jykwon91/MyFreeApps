import { describe, expect, it } from "vitest";
import { isNotFound } from "@/lib/isNotFound";

describe("isNotFound", () => {
  it.each([
    [{ status: 404 }, true],
    [{ error: { status: 404, data: {} } }, true],
    [{ status: 500 }, false],
    [{ error: { status: 503 } }, false],
    [undefined, false],
    ["404", false],
  ])("%j → %s", (err, expected) => {
    expect(isNotFound(err)).toBe(expected);
  });
});
