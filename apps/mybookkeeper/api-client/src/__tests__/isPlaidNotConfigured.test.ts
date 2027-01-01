import { describe, expect, it } from "vitest";
import { isPlaidNotConfigured } from "../utils/isPlaidNotConfigured";

describe("isPlaidNotConfigured", () => {
  it("is a 503 from the server and nothing else", () => {
    expect(isPlaidNotConfigured({ status: 503 })).toBe(true);
    expect(isPlaidNotConfigured({ status: 502 })).toBe(false);
    expect(isPlaidNotConfigured({ status: "FETCH_ERROR" })).toBe(false);
    expect(isPlaidNotConfigured(new Error("offline"))).toBe(false);
  });
});
