import { describe, it, expect } from "vitest";
import { buildNav } from "@/constants/nav";

describe("buildNav", () => {
  it("includes Support MyFreeApps once signed in", () => {
    const nav = buildNav({});
    expect(nav).toContainEqual(
      expect.objectContaining({ path: "/support-myfreeapps", label: "Support MyFreeApps" }),
    );
  });

  it("lists History between Practice and Settings", () => {
    const labels = buildNav({}).map((item) => item.label);
    expect(labels.indexOf("History")).toBe(labels.indexOf("Practice") + 1);
    expect(labels.indexOf("Settings")).toBe(labels.indexOf("History") + 1);
  });
});
