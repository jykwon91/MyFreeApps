import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadWalkGraph, resetLoadedWalkGraphs } from "../wow/hooks/useWalkGraphs";
import { configureWowPlatform } from "../wow/lib/platform/wowPlatform";
import type { WowPlatform } from "../wow/types/platform/wowPlatform";
import { WalkFileVersionError } from "../wow/worldMap/WalkFileVersionError";

const CONTINENT = 2991;

function platformWith(walkGraph: (mapId: number) => Promise<ArrayBuffer>): void {
  configureWowPlatform({ dataFiles: { walkGraph, walkGraphDeadlineMs: null } } as unknown as WowPlatform);
}

beforeEach(() => resetLoadedWalkGraphs());
afterEach(() => resetLoadedWalkGraphs());

describe("the walk graph cache", () => {
  it("fetches again after a failure, so Retry works", async () => {
    const walkGraph = vi.fn(async () => {
      throw new Error("offline");
    });
    platformWith(walkGraph);
    await expect(loadWalkGraph(CONTINENT)).rejects.toThrow("offline");
    await expect(loadWalkGraph(CONTINENT)).rejects.toThrow("offline");
    expect(walkGraph).toHaveBeenCalledTimes(2);
  });

  it("remembers a file of a layout the app can't read, so it isn't downloaded again to fail again", async () => {
    const walkGraph = vi.fn(async () => {
      throw new WalkFileVersionError();
    });
    platformWith(walkGraph);
    await expect(loadWalkGraph(CONTINENT)).rejects.toBeInstanceOf(WalkFileVersionError);
    await expect(loadWalkGraph(CONTINENT)).rejects.toBeInstanceOf(WalkFileVersionError);
    expect(walkGraph).toHaveBeenCalledTimes(1);
  });
});
