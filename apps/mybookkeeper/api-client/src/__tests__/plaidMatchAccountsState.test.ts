import { describe, expect, it } from "vitest";
import { plaidMatchAccountsState } from "../utils/plaidMatchAccountsState";

describe("plaidMatchAccountsState", () => {
  it("is loading before any list arrives", () => {
    expect(plaidMatchAccountsState(undefined, false)).toBe("loading");
  });

  it("is failed when the list never loaded and the request errored", () => {
    expect(plaidMatchAccountsState(undefined, true)).toBe("failed");
  });

  it("is ready for a loaded list, including an empty one", () => {
    expect(plaidMatchAccountsState([], false)).toBe("ready");
  });

  it("stays ready when a refresh failed over a list already held", () => {
    expect(plaidMatchAccountsState([], true)).toBe("ready");
  });
});
