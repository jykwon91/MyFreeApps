import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { PRICE_OVERRIDES_STORAGE_KEY, usePriceOverrides } from "@mygamingassistant/api-client/wow/hooks/useCraftPrices";
import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";

describe("usePriceOverrides.restoreMissing", () => {
  beforeEach(() => getWowPlatform().storage.remove(PRICE_OVERRIDES_STORAGE_KEY));

  it("puts back the cleared prices and keeps a price typed since, saved", () => {
    const { result } = renderHook(() => usePriceOverrides());
    act(() => result.current.setPrice(1, 100));
    act(() => result.current.setPrice(2, 200));
    act(() => result.current.replaceAll({}));
    act(() => result.current.setPrice(2, 999));
    act(() => result.current.restoreMissing({ "1": 100, "2": 200 }));
    expect(result.current.prices).toEqual({ "1": 100, "2": 999 });
    expect(JSON.parse(getWowPlatform().storage.read(PRICE_OVERRIDES_STORAGE_KEY) ?? "{}")).toEqual({ "1": 100, "2": 999 });
  });

  it("saves a price set just as the hook's screen goes away", () => {
    const { result, unmount } = renderHook(() => usePriceOverrides());
    const { setPrice } = result.current;
    unmount();
    setPrice(5, 500);
    expect(JSON.parse(getWowPlatform().storage.read(PRICE_OVERRIDES_STORAGE_KEY) ?? "{}")).toEqual({ "5": 500 });
  });
});
