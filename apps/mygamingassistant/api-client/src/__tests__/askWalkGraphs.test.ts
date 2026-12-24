import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetLoadedWalkGraphs, WALK_GRAPH_MAPS } from "../wow/hooks/useWalkGraphs";
import { loadAskWalkGraphs } from "../wow/lib/ask/loadAskWalkGraphs";
import { configureWowPlatform } from "../wow/lib/platform/wowPlatform";
import { withDeadline } from "../wow/lib/withDeadline";
import type { WowPlatform } from "../wow/types/platform/wowPlatform";

const CONTINENT = 2991;
const FILE = new URL(`../../../frontend/public/wow-walk/${CONTINENT}.walk`, import.meta.url);

function inflated(): ArrayBuffer {
  return new Uint8Array(gunzipSync(readFileSync(FILE))).buffer;
}

function platformWith(walkGraph: (mapId: number) => Promise<ArrayBuffer>, walkGraphDeadlineMs: number | null = null): void {
  configureWowPlatform({ dataFiles: { walkGraph, walkGraphDeadlineMs } } as unknown as WowPlatform);
}

beforeEach(() => resetLoadedWalkGraphs());
afterEach(() => resetLoadedWalkGraphs());

describe("withDeadline", () => {
  it("gives the value when it comes in time", async () => {
    expect(await withDeadline(Promise.resolve("here"), 1000)).toBe("here");
  });

  it("gives null when it isn't there by the deadline, and when it fails", async () => {
    expect(await withDeadline(new Promise<string>(() => undefined), 5)).toBeNull();
    expect(await withDeadline(Promise.reject(new Error("offline")), 1000)).toBeNull();
  });
});

describe("the walk graphs an Ask answer waits for", () => {
  it("is a continent the walk graphs cover", () => {
    expect(WALK_GRAPH_MAPS.has(CONTINENT)).toBe(true);
  });

  it("uses a graph that is there", async () => {
    platformWith(async () => inflated());
    const graphs = await loadAskWalkGraphs([CONTINENT]);
    expect([...graphs.keys()]).toEqual([CONTINENT]);
  });

  it("leaves a graph out when it fails, so the answer still comes with straight lines", async () => {
    platformWith(async () => {
      throw new Error("offline");
    });
    expect((await loadAskWalkGraphs([CONTINENT])).size).toBe(0);
  });

  it("waits for a slow file when the app sets no deadline, as the website does", async () => {
    platformWith(() => new Promise<ArrayBuffer>((resolve) => setTimeout(() => resolve(inflated()), 30)));
    expect([...(await loadAskWalkGraphs([CONTINENT])).keys()]).toEqual([CONTINENT]);
  });

  it("doesn't wait past the app's deadline for a file that isn't kept yet, and the download goes on for next time", async () => {
    let arrive: (bytes: ArrayBuffer) => void = () => undefined;
    const walkGraph = vi.fn(() => new Promise<ArrayBuffer>((resolve) => (arrive = resolve)));
    platformWith(walkGraph, 5);
    expect((await loadAskWalkGraphs([CONTINENT])).size).toBe(0);
    arrive(inflated());
    // The next question finds it loaded: no second download.
    const next = await loadAskWalkGraphs([CONTINENT]);
    expect([...next.keys()]).toEqual([CONTINENT]);
    expect(walkGraph).toHaveBeenCalledTimes(1);
  });
});
