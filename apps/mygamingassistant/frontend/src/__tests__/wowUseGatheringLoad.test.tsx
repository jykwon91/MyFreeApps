import { describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useGatheringLoad } from "@mygamingassistant/api-client/wow/hooks/useGatheringLoad";

describe("useGatheringLoad", () => {
  it("asks again in place after a failure, with a busy state until it settles", async () => {
    let calls = 0;
    let release: (n: number) => void = () => undefined;
    const load = (guide: string) => {
      calls += 1;
      if (calls === 1) return Promise.reject(new Error("offline"));
      return new Promise<number>((resolve) => {
        release = resolve;
      }).then((n) => n + guide.length);
    };
    const { result } = renderHook(() => useGatheringLoad("herbs", load));
    await waitFor(() => expect(result.current.status).toBe("error"));
    if (result.current.status !== "error") throw new Error("expected error");
    expect(result.current.retrying).toBe(false);
    act(() => result.current.status === "error" && result.current.retry());
    await waitFor(() => expect(result.current).toMatchObject({ status: "error", retrying: true }));
    act(() => release(1));
    await waitFor(() => expect(result.current).toEqual({ status: "ready", data: 6 }));
    expect(calls).toBe(2);
  });
});
