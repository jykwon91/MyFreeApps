import { describe, expect, it } from "vitest";
import { loadPreBisWorld } from "../wow/worldMap/loadPreBisWorld";
import { loadWorldMap } from "../wow/worldMap/loadWorldMap";

describe("the pre-raid plan's slice of the World Map", () => {
  it("holds exactly the zones and quest givers the full World Map decodes", async () => {
    const [slice, full] = await Promise.all([loadPreBisWorld(), loadWorldMap()]);
    expect(slice.zoneById.size).toBeGreaterThan(0);
    expect(slice.questGivers.length).toBeGreaterThan(0);
    expect(slice.zoneById).toEqual(full.zoneById);
    expect(slice.questGivers).toEqual(full.questGivers);
  });

  it("carries nothing else", async () => {
    expect(Object.keys(await loadPreBisWorld()).sort()).toEqual(["questGivers", "zoneById"]);
  });
});
