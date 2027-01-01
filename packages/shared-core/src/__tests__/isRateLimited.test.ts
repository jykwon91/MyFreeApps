import { describe, expect, it } from "vitest";
import { isRateLimited } from "../utils/isRateLimited";

describe("isRateLimited", () => {
  it("reads an RTK Query error's status", () => {
    expect(isRateLimited({ status: 429, data: {} })).toBe(true);
    expect(isRateLimited({ status: 404, data: {} })).toBe(false);
  });

  it("reads an axios error's response status", () => {
    expect(isRateLimited({ response: { status: 429 } })).toBe(true);
    expect(isRateLimited({ response: { status: 500 } })).toBe(false);
  });

  it("is false for no answer at all", () => {
    expect(isRateLimited(undefined)).toBe(false);
    expect(isRateLimited(new Error("Network Error"))).toBe(false);
    expect(isRateLimited({ status: "FETCH_ERROR" })).toBe(false);
  });
});
