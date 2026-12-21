import { describe, expect, it } from "vitest";
import { SUPPORT_LINKS } from "../constants/support";

describe("SUPPORT_LINKS", () => {
  it("is empty or a Ko-fi page, never some other address", () => {
    expect(SUPPORT_LINKS.kofiUrl).toMatch(/^$|^https:\/\/ko-fi\.com\/[A-Za-z0-9_]+$/);
  });

  it("is empty or an 11-character YouTube id", () => {
    expect(SUPPORT_LINKS.youtubeVideoId).toMatch(/^$|^[A-Za-z0-9_-]{11}$/);
  });
});
