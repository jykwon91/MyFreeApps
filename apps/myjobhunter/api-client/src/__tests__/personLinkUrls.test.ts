import { describe, expect, it } from "vitest";
import { personEmailUrl, personProfileUrl } from "../utils/personLinkUrls";

describe("personEmailUrl", () => {
  it("links a plain address", () => {
    expect(personEmailUrl(" ada@example.com ")).toBe("mailto:ada@example.com");
  });

  it("won't link anything that isn't one plain address", () => {
    expect(personEmailUrl("javascript:alert(1)")).toBeNull();
    expect(personEmailUrl("ada@example.com?bcc=eve@example.com")).toBeNull();
    expect(personEmailUrl("ada@example.com,eve@example.com")).toBeNull();
    expect(personEmailUrl("ask Ada")).toBeNull();
  });
});

describe("personProfileUrl", () => {
  it("links http and https only", () => {
    expect(personProfileUrl("https://www.linkedin.com/in/ada")).toBe("https://www.linkedin.com/in/ada");
    expect(personProfileUrl("javascript:alert(1)")).toBeNull();
    expect(personProfileUrl("linkedin.com/in/ada")).toBeNull();
  });
});
