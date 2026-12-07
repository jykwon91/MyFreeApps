/** With storage blocked (private mode, no cookies) ticks still work for the visit, as they did before the shared store. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetWowModules } from "@/test/resetWowModules";
import type { WowStorage } from "@mygamingassistant/api-client/wow/types/platform/wowStorage";

const BLOCKED: WowStorage = { read: () => null, write: () => undefined, remove: () => undefined, subscribe: () => () => undefined };
const KEY = "mga.wowForever.test.blocked.v1";

async function blockedStore() {
  await resetWowModules({ storage: BLOCKED });
  const { createIdSetStore } = await import("@mygamingassistant/api-client/wow/lib/checklists/createIdSetStore");
  return createIdSetStore<string>(KEY, (value): value is string => typeof value === "string");
}

beforeEach(() => vi.resetModules());

describe("a checklist with storage blocked", () => {
  it("keeps a tick for the visit", async () => {
    const store = await blockedStore();
    store.toggle("1");
    expect([...store.read()]).toEqual(["1"]);
  });

  it("unticks the last tick", async () => {
    const store = await blockedStore();
    store.toggle("1");
    store.toggle("1");
    expect(store.read().size).toBe(0);
  });

  it("clears, and Undo brings the ticks back", async () => {
    const store = await blockedStore();
    store.set(["1", "2"], true);
    const undo = store.clear();
    expect(store.read().size).toBe(0);
    undo();
    expect(new Set(store.read())).toEqual(new Set(["1", "2"]));
  });
});
