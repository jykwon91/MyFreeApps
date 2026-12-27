import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NOT_SOLD_YET } from "@mygamingassistant/api-client/wow/crafting/autoPriceText";
import { priceFieldHelper, priceFieldText } from "@mygamingassistant/api-client/wow/crafting/priceFieldText";
import { PRICE_DEBOUNCE_MS, usePriceFieldEdit } from "@mygamingassistant/api-client/wow/hooks/usePriceFieldEdit";
import type { AutoPrice } from "@mygamingassistant/api-client/wow/types/autoPrice";

const AUTO = { copper: 500, source: "auction" } as unknown as AutoPrice;

describe("priceFieldText and priceFieldHelper", () => {
  it("shows nothing for no price and the price's own words for one", () => {
    expect(priceFieldText(undefined)).toBe("");
    expect(priceFieldText(12_000)).toBe("1g 20s");
  });

  it("says what a typed price reads as, so a bare number is never a guess", () => {
    expect(priceFieldHelper("35", AUTO, "Auction house", true)).toEqual({ message: "= 35s · your price", invalid: false });
  });

  it("says a price it can't read, and where an automatic one came from, and that nobody sells it yet", () => {
    expect(priceFieldHelper("lots", AUTO, "Auction house", true)).toEqual({ message: "Try 1g 20s", invalid: true });
    expect(priceFieldHelper("", AUTO, "Auction house", true)).toEqual({ message: "Auction house", invalid: false });
    expect(priceFieldHelper("", undefined, "", true)).toEqual({ message: NOT_SOLD_YET, invalid: false });
    expect(priceFieldHelper("", undefined, "", false)).toEqual({ message: "", invalid: false });
  });
});

describe("usePriceFieldEdit", () => {
  it("commits what was typed after a pause, once", async () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => usePriceFieldEdit({ itemId: 7, value: undefined, auto: AUTO, onCommit }));
    act(() => result.current.change("1g"));
    act(() => result.current.change("1g 20s"));
    expect(onCommit).not.toHaveBeenCalled();
    await waitFor(() => expect(onCommit).toHaveBeenCalledTimes(1));
    expect(onCommit).toHaveBeenCalledWith(7, 12_000);
  });

  it("commits at once on blur, and an emptied field drops your price", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => usePriceFieldEdit({ itemId: 7, value: 9_000, auto: AUTO, onCommit }));
    act(() => result.current.settle("", true));
    expect(onCommit).toHaveBeenCalledWith(7, null);
    expect(result.current.text).toBe("5s");
  });

  it("treats typing the automatic price as no price of your own, and an unreadable one as nothing", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => usePriceFieldEdit({ itemId: 7, value: 9_000, auto: AUTO, onCommit }));
    act(() => result.current.settle("5s", false));
    expect(onCommit).toHaveBeenLastCalledWith(7, null);
    onCommit.mockClear();
    act(() => result.current.settle("lots", false));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("follows a price changed from outside, such as Undo", () => {
    const onCommit = vi.fn();
    const { result, rerender } = renderHook(({ value }) => usePriceFieldEdit({ itemId: 7, value, auto: AUTO, onCommit }), { initialProps: { value: 9_000 as number | undefined } });
    rerender({ value: undefined });
    expect(result.current.text).toBe("5s");
  });
  it("saves a price still waiting out its pause when the field goes away, once", async () => {
    const onCommit = vi.fn();
    const { result, unmount } = renderHook(() => usePriceFieldEdit({ itemId: 7, value: undefined, auto: AUTO, onCommit }));
    act(() => result.current.change("3g"));
    expect(onCommit).not.toHaveBeenCalled();
    unmount();
    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(7, 30_000);
    await new Promise((resolve) => setTimeout(resolve, PRICE_DEBOUNCE_MS * 2));
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("saves nothing on unmount when nothing is waiting", () => {
    const onCommit = vi.fn();
    const { result, unmount } = renderHook(() => usePriceFieldEdit({ itemId: 7, value: undefined, auto: AUTO, onCommit }));
    act(() => result.current.change("3g"));
    act(() => result.current.settle("3g", true));
    onCommit.mockClear();
    unmount();
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("says a price once when Done is pressed and the field is then left", () => {
    const onCommit = vi.fn();
    const { result } = renderHook(() => usePriceFieldEdit({ itemId: 7, value: undefined, auto: AUTO, onCommit }));
    act(() => result.current.change("3g"));
    act(() => result.current.settle("3g", false));
    act(() => result.current.settle("3g", true));
    expect(onCommit).toHaveBeenCalledTimes(1);
  });
});
