import { resolveMediaUrl } from "../src/utils/mediaUrl";

const BASE = "https://site.example";

describe("resolveMediaUrl", () => {
  it("resolves a path on the website against its address", () => {
    expect(resolveMediaUrl("/minimaps/cs2/ancient.png", BASE)).toBe("https://site.example/minimaps/cs2/ancient.png");
  });

  it("does not double the slash when either side has one", () => {
    expect(resolveMediaUrl("minimaps/a.png", `${BASE}/`)).toBe("https://site.example/minimaps/a.png");
  });

  it("leaves a full address as it is", () => {
    expect(resolveMediaUrl("https://img.example/a.png", BASE)).toBe("https://img.example/a.png");
  });

  it("gives a host-only address the website's scheme", () => {
    expect(resolveMediaUrl("//cdn.example/a.png", BASE)).toBe("https://cdn.example/a.png");
  });

  it("gives nothing for no picture", () => {
    expect(resolveMediaUrl(null, BASE)).toBeNull();
    expect(resolveMediaUrl(undefined, BASE)).toBeNull();
    expect(resolveMediaUrl("", BASE)).toBeNull();
  });
});
