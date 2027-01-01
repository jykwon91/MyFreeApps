import { describe, expect, it } from "vitest";
import { raidBannerPath, raidIconUrl } from "../wow/lib/raidIconUrl";

describe("raidIconUrl", () => {
  it("joins the base, the icon's name and the page's version", () => {
    expect(raidIconUrl("https://mga.example/api/discord/raid-icons", "warrior_fury", "v2")).toBe(
      "https://mga.example/api/discord/raid-icons/warrior_fury.png?v=v2",
    );
  });

  it("encodes a name and a version that aren't plain", () => {
    expect(raidIconUrl("/api/discord/raid-icons", "a b", "1&2")).toBe("/api/discord/raid-icons/a%20b.png?v=1%262");
  });
});

describe("raidBannerPath", () => {
  it("keeps a path on the site", () => {
    expect(raidBannerPath("/api/discord/raid-banners/onyxia.png?v=e2e")).toBe("/api/discord/raid-banners/onyxia.png?v=e2e");
  });

  it.each([null, "", "https://elsewhere.example/a.png", "//elsewhere.example/a.png", "/\\elsewhere.example/a.png", "data:image/png;base64,AA"])(
    "refuses %s",
    (value) => {
      expect(raidBannerPath(value)).toBeNull();
    },
  );
});
