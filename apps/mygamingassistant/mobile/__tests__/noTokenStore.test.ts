import { noTokenStore } from "../src/lib/noTokenStore";

describe("the app's token store", () => {
  it("reads as signed out", () => {
    expect(noTokenStore.get()).toBeNull();
  });

  it("refuses to keep a token, as the platform's contract asks", () => {
    expect(() => noTokenStore.set("a-token")).toThrow("no sign-in");
  });

  it("has nothing to clear", () => {
    expect(() => noTokenStore.clear()).not.toThrow();
  });
});
