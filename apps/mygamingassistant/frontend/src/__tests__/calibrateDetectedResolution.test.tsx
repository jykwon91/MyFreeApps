import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDetectedResolution } from "@/pages/LiveCs2Calibrate/useDetectedResolution";

const monitor = vi.hoisted(() => ({
  answer: (_: { width: number; height: number }) => {},
  fail: (_: Error) => {},
}));

vi.mock("@/lib/tauri", () => ({
  invokeTauri: () =>
    new Promise((resolve, reject) => {
      monitor.answer = resolve;
      monitor.fail = reject;
    }),
}));

/** Applies the updater passed to the setter against a given current query. */
function appliedTo(setSearchParams: ReturnType<typeof vi.fn>, search: string): string {
  const update = setSearchParams.mock.calls[0][0] as (prev: URLSearchParams) => URLSearchParams;
  return update(new URLSearchParams(search)).toString();
}

describe("useDetectedResolution", () => {
  beforeEach(() => {
    monitor.answer = () => {};
    monitor.fail = () => {};
  });

  it("does nothing outside the desktop shell", () => {
    const set = vi.fn();
    const { result } = renderHook(() => useDetectedResolution(false, set));
    expect(result.current).toBeNull();
    expect(set).not.toHaveBeenCalled();
  });

  it("returns the monitor's resolution and preselects it in ?res= with replace", async () => {
    const set = vi.fn();
    const { result } = renderHook(() => useDetectedResolution(true, set));
    await act(async () => monitor.answer({ width: 2560, height: 1440 }));
    expect(result.current).toEqual({ width: 2560, height: 1440 });
    expect(set.mock.calls[0][1]).toEqual({ replace: true });
    expect(appliedTo(set, "map=inferno")).toBe("map=inferno&res=2560x1440");
  });

  it("does not overwrite an existing ?res=", async () => {
    const set = vi.fn();
    renderHook(() => useDetectedResolution(true, set));
    await act(async () => monitor.answer({ width: 2560, height: 1440 }));
    expect(appliedTo(set, "res=3840x2160")).toBe("res=3840x2160");
  });

  it("writes nothing when unmounted before the answer", async () => {
    const set = vi.fn();
    const { result, unmount } = renderHook(() => useDetectedResolution(true, set));
    unmount();
    await act(async () => monitor.answer({ width: 2560, height: 1440 }));
    expect(set).not.toHaveBeenCalled();
    expect(result.current).toBeNull();
  });

  it("stays quiet when the pipeline is not registered", async () => {
    const set = vi.fn();
    const { result } = renderHook(() => useDetectedResolution(true, set));
    await act(async () => monitor.fail(new Error("no pipeline")));
    expect(result.current).toBeNull();
    expect(set).not.toHaveBeenCalled();
  });
});
