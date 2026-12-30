import { describe, expect, it, vi } from "vitest";
import { memoizeUntilFailure } from "../utils/memoizeUntilFailure";

describe("memoizeUntilFailure", () => {
  it("loads once and gives every call the same promise", async () => {
    const load = vi.fn().mockResolvedValue("data");
    const get = memoizeUntilFailure(load);

    const first = get();
    expect(get()).toBe(first);
    expect(await first).toBe("data");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("does not load before the first call", () => {
    const load = vi.fn().mockResolvedValue("data");
    memoizeUntilFailure(load);

    expect(load).not.toHaveBeenCalled();
  });

  it("hands callers the failure, then tries again on the next call", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("data");
    const get = memoizeUntilFailure(load);

    await expect(get()).rejects.toThrow("offline");
    expect(await get()).toBe("data");
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("keeps a success even after an earlier failure was forgotten", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("data");
    const get = memoizeUntilFailure(load);

    await expect(get()).rejects.toThrow("offline");
    await get();
    await get();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shares one in-flight load between callers that arrive before it settles", async () => {
    let resolve: (value: string) => void = () => undefined;
    const load = vi.fn().mockReturnValue(new Promise<string>((r) => (resolve = r)));
    const get = memoizeUntilFailure(load);

    const a = get();
    const b = get();
    resolve("data");
    expect(await Promise.all([a, b])).toEqual(["data", "data"]);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
