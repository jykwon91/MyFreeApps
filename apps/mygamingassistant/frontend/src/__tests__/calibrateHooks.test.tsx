/**
 * Pins the behaviours split out of the CS2 calibrate page: cropped snapshot,
 * dirty-leave guard, keyboard shortcuts, live status and the section helpers.
 */
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dirtyNames, isSection } from "@/lib/calibrateSections";
import { useCalibrateShortcuts } from "@/pages/LiveCs2Calibrate/useCalibrateShortcuts";
import { useCroppedSnapshot } from "@/pages/LiveCs2Calibrate/useCroppedSnapshot";
import { useDirtyLeaveGuard } from "@/pages/LiveCs2Calibrate/useDirtyLeaveGuard";
import { useDirtyLiveStatus } from "@/pages/LiveCs2Calibrate/useDirtyLiveStatus";
import type { CalibrateShortcutsArgs } from "@/pages/LiveCs2Calibrate/CalibrateShortcutsArgs";

describe("calibrate section helpers", () => {
  it("accepts only the three sections", () => {
    expect(["region", "zones", "dots"].every(isSection)).toBe(true);
    expect(isSection("nope")).toBe(false);
  });

  it("names dirty sections in rail order", () => {
    expect(dirtyNames({ region: true, zones: false, dots: true })).toEqual(["Region", "Dots"]);
    expect(dirtyNames({ region: false, zones: false, dots: false })).toEqual([]);
  });
});

describe("useDirtyLiveStatus", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("names dirty sections after 300 ms and clears when clean", () => {
    const { result, rerender } = renderHook(({ d }) => useDirtyLiveStatus(d), {
      initialProps: { d: { region: true, zones: false, dots: true } },
    });
    expect(result.current).toBe("");
    act(() => void vi.advanceTimersByTime(300));
    expect(result.current).toBe("region edited, dots edited");
    rerender({ d: { region: false, zones: false, dots: false } });
    act(() => void vi.advanceTimersByTime(300));
    expect(result.current).toBe("");
  });

  it("clears the pending timer on unmount", () => {
    const { unmount } = renderHook(() => useDirtyLiveStatus({ region: true, zones: false, dots: false }));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("useCalibrateShortcuts", () => {
  function setup(over: Partial<CalibrateShortcutsArgs> = {}) {
    const args: CalibrateShortcutsArgs = {
      section: "region",
      shortcutsOpen: false,
      setSection: vi.fn(),
      setShortcutsOpen: vi.fn(),
      onSave: vi.fn(),
      onUndo: vi.fn(),
      onRedo: vi.fn(),
      onRecapture: vi.fn(),
      ...over,
    };
    renderHook(() => useCalibrateShortcuts(args));
    return args;
  }

  it("switches sections with 1/2/3", () => {
    const a = setup();
    fireEvent.keyDown(document, { key: "1" });
    fireEvent.keyDown(document, { key: "2" });
    fireEvent.keyDown(document, { key: "3" });
    expect(vi.mocked(a.setSection).mock.calls.map((c) => c[0])).toEqual(["region", "zones", "dots"]);
  });

  it("saves the active section on Ctrl/Cmd+S", () => {
    const a = setup({ section: "zones" });
    fireEvent.keyDown(document, { key: "s", ctrlKey: true });
    fireEvent.keyDown(document, { key: "s", metaKey: true });
    expect(a.onSave).toHaveBeenCalledTimes(2);
    expect(a.onSave).toHaveBeenCalledWith("zones");
  });

  it("undoes on Ctrl+Z and redoes on Ctrl+Shift+Z", () => {
    const a = setup();
    fireEvent.keyDown(document, { key: "z", ctrlKey: true });
    fireEvent.keyDown(document, { key: "Z", ctrlKey: true, shiftKey: true });
    expect(a.onUndo).toHaveBeenCalledTimes(1);
    expect(a.onRedo).toHaveBeenCalledTimes(1);
  });

  it("recaptures with R only in the region section", () => {
    const region = setup();
    fireEvent.keyDown(document, { key: "r" });
    expect(region.onRecapture).toHaveBeenCalledTimes(1);
    const zones = setup({ section: "zones" });
    fireEvent.keyDown(document, { key: "r" });
    expect(zones.onRecapture).not.toHaveBeenCalled();
  });

  it("opens help on ? and closes it on Escape only while open", () => {
    const closed = setup();
    fireEvent.keyDown(document, { key: "?" });
    expect(closed.setShortcutsOpen).toHaveBeenCalledWith(true);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(closed.setShortcutsOpen).toHaveBeenCalledTimes(1);
    const open = setup({ shortcutsOpen: true });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(open.setShortcutsOpen).toHaveBeenCalledWith(false);
  });

  it("fires the latest callbacks after a rerender", () => {
    const first = {
      section: "region", shortcutsOpen: false, setSection: vi.fn(), setShortcutsOpen: vi.fn(),
      onSave: vi.fn(), onUndo: vi.fn(), onRedo: vi.fn(), onRecapture: vi.fn(),
    } satisfies CalibrateShortcutsArgs;
    const next = { ...first, onSave: vi.fn(), onUndo: vi.fn(), onRedo: vi.fn() };
    const { rerender } = renderHook((args: CalibrateShortcutsArgs) => useCalibrateShortcuts(args), {
      initialProps: first as CalibrateShortcutsArgs,
    });
    rerender(next);
    fireEvent.keyDown(document, { key: "s", ctrlKey: true });
    fireEvent.keyDown(document, { key: "z", ctrlKey: true });
    fireEvent.keyDown(document, { key: "z", ctrlKey: true, shiftKey: true });
    expect(next.onSave).toHaveBeenCalledTimes(1);
    expect(next.onUndo).toHaveBeenCalledTimes(1);
    expect(next.onRedo).toHaveBeenCalledTimes(1);
    expect(first.onSave).not.toHaveBeenCalled();
    expect(first.onUndo).not.toHaveBeenCalled();
    expect(first.onRedo).not.toHaveBeenCalled();
  });

  it("ignores keys typed into form fields", () => {
    const a = setup();
    render(<input aria-label="field" />);
    fireEvent.keyDown(screen.getByLabelText("field"), { key: "2" });
    fireEvent.keyDown(screen.getByLabelText("field"), { key: "s", ctrlKey: true });
    expect(a.setSection).not.toHaveBeenCalled();
    expect(a.onSave).not.toHaveBeenCalled();
  });
});

describe("useDirtyLeaveGuard", () => {
  function Probe({ dirty }: { dirty: boolean }) {
    const guard = useDirtyLeaveGuard(dirty);
    return (
      <div>
        <p data-testid="open">{String(guard.confirmOpen)}</p>
        <button onClick={guard.confirmLeave}>leave</button>
        <button onClick={guard.cancelLeave}>stay</button>
      </div>
    );
  }

  function renderProbe(dirty: boolean) {
    const router = createMemoryRouter(
      [
        { path: "/a", element: <Probe dirty={dirty} /> },
        { path: "/b", element: <p>B</p> },
      ],
      { initialEntries: ["/a"] },
    );
    render(<RouterProvider router={router} />);
    return router;
  }

  it("lets a clean page navigate", async () => {
    const router = renderProbe(false);
    await act(() => router.navigate("/b"));
    expect(router.state.location.pathname).toBe("/b");
  });

  it("blocks a dirty page, then stays on cancel", async () => {
    const router = renderProbe(true);
    await act(() => router.navigate("/b"));
    expect(router.state.location.pathname).toBe("/a");
    expect(screen.getByTestId("open").textContent).toBe("true");
    fireEvent.click(screen.getByText("stay"));
    expect(screen.getByTestId("open").textContent).toBe("false");
    expect(router.state.location.pathname).toBe("/a");
    // blocker.reset ran: a second attempt is blocked again and re-opens the dialog.
    await act(() => router.navigate("/b"));
    expect(router.state.location.pathname).toBe("/a");
    expect(screen.getByTestId("open").textContent).toBe("true");
  });

  it("leaves on confirm", async () => {
    const router = renderProbe(true);
    await act(() => router.navigate("/b"));
    await act(async () => fireEvent.click(screen.getByText("leave")));
    expect(router.state.location.pathname).toBe("/b");
  });

  it("does not block a query-only change", async () => {
    const router = renderProbe(true);
    await act(() => router.navigate("/a?map=inferno"));
    expect(router.state.location.search).toBe("?map=inferno");
  });

  it("asks before unload only while dirty", () => {
    const { rerender } = render(<RouterProvider router={createMemoryRouter([{ path: "/", element: <Probe dirty /> }])} />);
    const dirtyEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(dirtyEvent);
    expect(dirtyEvent.defaultPrevented).toBe(true);
    rerender(<RouterProvider router={createMemoryRouter([{ path: "/", element: <Probe dirty={false} /> }])} />);
    const cleanEvent = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(cleanEvent);
    expect(cleanEvent.defaultPrevented).toBe(false);
  });
});

describe("useCroppedSnapshot", () => {
  const drawImage = vi.fn();
  const region = { x: 10, y: 20, width: 30, height: 40 };
  const snapshot = { png_base64: "AAAA", width: 100, height: 100 };

  beforeEach(() => {
    drawImage.mockClear();
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null;
        set src(_: string) {
          queueMicrotask(() => this.onload?.());
        }
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      imageSmoothingEnabled: true,
      drawImage,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,CROP");
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is null with no snapshot", () => {
    const { result } = renderHook(() => useCroppedSnapshot(null, region));
    expect(result.current).toBeNull();
  });

  it("is null for an empty region", () => {
    const { result } = renderHook(() => useCroppedSnapshot(snapshot, { ...region, width: 0 }));
    expect(result.current).toBeNull();
  });

  it("crops the snapshot to the region at 1x", async () => {
    const { result } = renderHook(() => useCroppedSnapshot(snapshot, region));
    await act(async () => {});
    expect(result.current).toBe("data:image/png;base64,CROP");
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 10, 20, 30, 40, 0, 0, 30, 40);
  });

  it("clears at once when the snapshot goes away", async () => {
    const { result, rerender } = renderHook(({ s }) => useCroppedSnapshot(s, region), {
      initialProps: { s: snapshot as typeof snapshot | null },
    });
    await act(async () => {});
    expect(result.current).not.toBeNull();
    rerender({ s: null });
    expect(result.current).toBeNull();
  });

  it("is null when the canvas cannot export", async () => {
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(() => {
      throw new Error("tainted");
    });
    const { result } = renderHook(() => useCroppedSnapshot(snapshot, region));
    await act(async () => {});
    expect(result.current).toBeNull();
  });
});
