import { act, renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { configureWowPlatform, getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { PriceArchive } from "@mygamingassistant/api-client/wow/types/platform/priceArchive";
import type { PriceListResponse } from "@mygamingassistant/api-client/wow/types/priceListResponse";
import { webPlatform } from "@/games/wow-forever/web/webPlatform";
import { priceList, pricesFailed, pricesLoading, pricesReady, PRICES_QUERY_OPTIONS } from "@/test/auctionPricesStub";

const usePricesQuery = vi.hoisted(() => vi.fn());
vi.mock("@mygamingassistant/api-client/wow/api/wowPricesApi", () => ({ useGetWowPricesQuery: usePricesQuery }));

const wrapper = ({ children }: { children: ReactNode }) => createElement(MemoryRouter, null, children);

const SAVED = priceList([[2589, 100, "Linen Cloth"]], "2026-11-06T06:00:00Z");
const LIVE = priceList([[2589, 250, "Linen Cloth"]], "2026-11-06T09:00:00Z");

function archive(saved: Record<string, PriceListResponse> = {}) {
  const save = vi.fn();
  const read = vi.fn((house: { server: string; faction: string }) => saved[`${house.server}:${house.faction}`] ?? null);
  const value: PriceArchive = { read, save };
  return { value, read, save };
}

function useWith(prices: PriceArchive) {
  configureWowPlatform({ ...webPlatform, priceArchive: prices });
}

function render(faction: "alliance" | "horde" = "alliance") {
  return renderHook(() => useAuctionPrices(faction), { wrapper });
}

beforeEach(() => usePricesQuery.mockReset());
afterEach(() => configureWowPlatform(webPlatform));

describe("useAuctionPrices with no saved prices (the website)", () => {
  it("is loading, then live", () => {
    usePricesQuery.mockReturnValue(pricesLoading());
    expect(render().result.current).toMatchObject({ status: "loading", prices: null, origin: "live", refreshFailed: false });
    usePricesQuery.mockReturnValue(pricesReady(LIVE));
    expect(render().result.current).toMatchObject({ status: "ready", origin: "live", refreshFailed: false });
  });

  it("is an error when the first read fails", () => {
    usePricesQuery.mockReturnValue(pricesFailed());
    expect(render().result.current).toMatchObject({ status: "error", prices: null, refreshFailed: false });
  });

  it("asks the query to read again on mount once its data is 10 minutes old, and on every return to the front", () => {
    usePricesQuery.mockReturnValue(pricesLoading());
    render();
    expect(usePricesQuery).toHaveBeenCalledWith({ server: "pvp", faction: "alliance" }, PRICES_QUERY_OPTIONS);
  });

  it("reports a failed refetch while the held prices stay on screen", () => {
    usePricesQuery.mockReturnValue({ ...pricesReady(LIVE), isError: true });
    const { status, prices, refreshFailed, origin } = render().result.current;
    expect(status).toBe("ready");
    expect(prices?.byId.get(2589)?.marketValue).toBe(250);
    expect(refreshFailed).toBe(true);
    expect(origin).toBe("live");
  });

  it("reads again through retry, which settles when the read does", async () => {
    const failed = pricesFailed();
    usePricesQuery.mockReturnValue(failed);
    const { retry } = render().result.current;
    await expect(retry()).resolves.toBeUndefined();
    expect(failed.refetch).toHaveBeenCalledOnce();
  });

  it("holds the failure while a retry of it runs, which RTK would otherwise clear at once", async () => {
    let finish: () => void = () => undefined;
    const failed = { ...pricesFailed(), refetch: vi.fn(() => new Promise<void>((resolve) => (finish = resolve))) };
    usePricesQuery.mockReturnValue(failed);
    const view = render();
    let retried: Promise<void> = Promise.resolve();
    act(() => {
      retried = view.result.current.retry();
    });
    usePricesQuery.mockReturnValue(pricesLoading());
    view.rerender();
    expect(view.result.current.status).toBe("error");
    await act(async () => {
      finish();
      await retried;
    });
    usePricesQuery.mockReturnValue(pricesReady(LIVE));
    view.rerender();
    expect(view.result.current).toMatchObject({ status: "ready", refreshFailed: false });
  });

  it("keeps the prices on screen flagged as failed while a retry runs over them", () => {
    const { value } = archive({ "pvp:alliance": SAVED });
    useWith(value);
    usePricesQuery.mockReturnValue({ ...pricesFailed(), refetch: vi.fn(() => new Promise<void>(() => undefined)) });
    const view = render();
    act(() => void view.result.current.retry());
    usePricesQuery.mockReturnValue(pricesLoading());
    view.rerender();
    expect(view.result.current).toMatchObject({ status: "ready", origin: "saved", refreshFailed: true });
  });

  it("saves nothing and asks for nothing from the default archive", () => {
    usePricesQuery.mockReturnValue(pricesReady(LIVE));
    expect(() => render()).not.toThrow();
    expect(getWowPlatform().priceArchive.read({ server: "pvp", faction: "alliance" })).toBeNull();
  });
});

describe("useAuctionPrices with prices saved on the device (the phone)", () => {
  it("fills in the saved set while the live answer is fetching", () => {
    const { value } = archive({ "pvp:alliance": SAVED });
    useWith(value);
    usePricesQuery.mockReturnValue(pricesLoading());
    const state = render().result.current;
    expect(state).toMatchObject({ status: "ready", origin: "saved", refreshFailed: false });
    expect(state.prices?.byId.get(2589)?.marketValue).toBe(100);
  });

  it("keeps the saved set after a failure and says the refresh failed", () => {
    const { value } = archive({ "pvp:alliance": SAVED });
    useWith(value);
    usePricesQuery.mockReturnValue(pricesFailed());
    const state = render().result.current;
    expect(state).toMatchObject({ status: "ready", origin: "saved", refreshFailed: true });
    expect(state.prices?.byId.get(2589)?.marketValue).toBe(100);
  });

  it("lets the live answer win over the saved one, and saves it", () => {
    const { value, save } = archive({ "pvp:alliance": SAVED });
    useWith(value);
    usePricesQuery.mockReturnValue(pricesReady(LIVE));
    const state = render().result.current;
    expect(state).toMatchObject({ status: "ready", origin: "live" });
    expect(state.prices?.byId.get(2589)?.marketValue).toBe(250);
    expect(save).toHaveBeenCalledExactlyOnceWith({ server: "pvp", faction: "alliance" }, LIVE);
  });

  it("does not save an empty answer", () => {
    const { value, save } = archive();
    useWith(value);
    usePricesQuery.mockReturnValue(pricesReady(priceList([])));
    render();
    expect(save).not.toHaveBeenCalled();
  });

  it("keeps one saved set per house", () => {
    const horde = priceList([[2589, 999, "Linen Cloth"]], "2026-11-06T06:00:00Z", "horde");
    const { value } = archive({ "pvp:alliance": SAVED, "pvp:horde": horde });
    useWith(value);
    usePricesQuery.mockReturnValue(pricesLoading());
    expect(render("alliance").result.current.prices?.byId.get(2589)?.marketValue).toBe(100);
    expect(render("horde").result.current.prices?.byId.get(2589)?.marketValue).toBe(999);
  });

  it("shows nothing saved for a house that has no saved set", () => {
    const { value } = archive({ "pvp:alliance": SAVED });
    useWith(value);
    usePricesQuery.mockReturnValue(pricesFailed());
    expect(render("horde").result.current).toMatchObject({ status: "error", prices: null, origin: "live" });
  });
});
