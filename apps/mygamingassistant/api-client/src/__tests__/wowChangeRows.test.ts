import { describe, expect, it, vi } from "vitest";

vi.mock("../wow/data/icons/wowIcons.json", () => {
  throw new Error("wowIcons.json was loaded");
});

describe("the Changes rows without the icon map", () => {
  it("load every category, with the icon item id kept for a caller that draws icons later", async () => {
    const { loadChangeRows } = await import("../wow/lib/changes/loadChangeRows");
    const items = await loadChangeRows("items");
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((entry) => entry.icon === null || entry.iconItemId === null)).toBe(true);
    expect(items.some((entry) => entry.iconItemId !== null)).toBe(true);
    await expect(loadChangeRows("quests")).resolves.not.toHaveLength(0);
  });
});
