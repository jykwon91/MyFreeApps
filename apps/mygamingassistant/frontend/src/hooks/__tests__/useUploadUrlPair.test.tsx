import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { UploadUrlPair } from "@/types/lineup/uploadUrlPair";
import { useUploadUrlPair } from "../useUploadUrlPair";

function pair(id: string): UploadUrlPair {
  return {
    lineup_id: id,
    stand_upload_url: `https://put/${id}/stand`,
    aim_upload_url: `https://put/${id}/aim`,
    stand_object_key: `${id}-stand`,
    aim_object_key: `${id}-aim`,
  };
}

function deferred<T>() {
  let resolve: (v: T) => void = () => {};
  let reject: (e: unknown) => void = () => {};
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe("useUploadUrlPair", () => {
  it("shares one in-flight request between simultaneous callers", async () => {
    const d = deferred<UploadUrlPair>();
    const fetchPair = vi.fn(() => d.promise);
    const { result } = renderHook(() => useUploadUrlPair(fetchPair));

    let a!: Promise<UploadUrlPair>;
    let b!: Promise<UploadUrlPair>;
    act(() => {
      a = result.current.ensureUploadUrls();
      b = result.current.ensureUploadUrls();
    });
    await act(async () => d.resolve(pair("l1")));

    expect(fetchPair).toHaveBeenCalledTimes(1);
    expect(await a).toBe(await b);
    expect(result.current.lineupId).toBe("l1");
  });

  it("serves the cached pair after the request settles", async () => {
    const fetchPair = vi.fn(async () => pair("l1"));
    const { result } = renderHook(() => useUploadUrlPair(fetchPair));
    await act(async () => { await result.current.ensureUploadUrls(); });
    await act(async () => { await result.current.ensureUploadUrls(); });
    expect(fetchPair).toHaveBeenCalledTimes(1);
  });

  it("does not cache a failure: a retry fetches again", async () => {
    const fetchPair = vi
      .fn<() => Promise<UploadUrlPair>>()
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(pair("l2"));
    const { result } = renderHook(() => useUploadUrlPair(fetchPair));

    await act(async () => {
      await expect(result.current.ensureUploadUrls()).rejects.toThrow("boom");
    });
    let second!: UploadUrlPair;
    await act(async () => { second = await result.current.ensureUploadUrls(); });

    expect(fetchPair).toHaveBeenCalledTimes(2);
    expect(second.lineup_id).toBe("l2");
  });

  it("rejects every simultaneous caller when the shared request fails", async () => {
    const d = deferred<UploadUrlPair>();
    const { result } = renderHook(() => useUploadUrlPair(() => d.promise));
    let a!: Promise<UploadUrlPair>;
    let b!: Promise<UploadUrlPair>;
    act(() => {
      a = result.current.ensureUploadUrls();
      b = result.current.ensureUploadUrls();
    });
    const settled = Promise.allSettled([a, b]);
    await act(async () => d.reject(new Error("boom")));
    expect((await settled).map((r) => r.status)).toEqual(["rejected", "rejected"]);
  });
});
