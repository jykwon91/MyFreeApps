import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useItemTooltipData } from "@mygamingassistant/api-client/wow/hooks/useItemTooltipData";

// Hand of Justice (11815) lives in shard 39: the first load fails, the next succeeds.
vi.mock("@mygamingassistant/api-client/wow/data/itemPages/itemPageShards", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@mygamingassistant/api-client/wow/data/itemPages/itemPageShards")>();
  const key = Object.keys(actual.FOREVER_ITEM_SHARDS).find((k) => k.endsWith("/39.json")) as string;
  const real = actual.FOREVER_ITEM_SHARDS[key];
  let calls = 0;
  return { ...actual, FOREVER_ITEM_SHARDS: { [key]: () => (++calls === 1 ? Promise.reject(new Error("offline")) : real()) } };
});

describe("an item tooltip that failed to load", () => {
  it("loads again in place when asked to retry, without the tooltip being closed and reopened", async () => {
    const { result } = renderHook(() => useItemTooltipData(11815));
    await waitFor(() => expect(result.current.status).toBe("error"));
    act(() => {
      if (result.current.status === "error") result.current.retry();
    });
    await waitFor(() => expect(result.current.status).toBe("ready"));
  });
});
