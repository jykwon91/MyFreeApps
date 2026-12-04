import { renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { Provider } from "react-redux";
import { describe, expect, it, vi } from "vitest";
import { store } from "@/lib/store";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useAskToolData } from "@mygamingassistant/api-client/wow/hooks/ask/useAskToolData";
import type { WorldMapData } from "@mygamingassistant/api-client/wow/types/worldMap";
import { ASK_WORLD } from "./wowAskWorld";

const merged: WorldMapData = { ...ASK_WORLD };

vi.mock("@mygamingassistant/api-client/wow/hooks/useWorldMap", () => ({
  useWorldMap: () => ({ status: LOAD_STATUS.ready, data: merged, retry: () => undefined, capturesFailed: false }),
}));

describe("useAskToolData", () => {
  it("searches the World Map's merged data (Classic + Seen in game captures), not the raw seed", () => {
    const { result } = renderHook(() => useAskToolData(), {
      wrapper: ({ children }: { children: ReactNode }) => createElement(Provider, { store, children }),
    });
    expect(result.current.data?.world).toBe(merged);
  });
});
