import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useConsecutiveReadFailures } from "../useConsecutiveReadFailures";

type Props = { key: string | null; isError: boolean; requestId?: string; fulfilledTimeStamp?: number };

function setup(initial: Props) {
  return renderHook(
    ({ key, isError, requestId, fulfilledTimeStamp }: Props) =>
      useConsecutiveReadFailures(key, { isError, error: isError ? { status: 503 } : undefined, requestId, fulfilledTimeStamp }),
    { initialProps: initial },
  );
}

describe("useConsecutiveReadFailures", () => {
  it("counts each failed request once, through the pending gaps", () => {
    const { result, rerender } = setup({ key: "j1", isError: true, requestId: "r1" });
    expect(result.current.count).toBe(1);
    rerender({ key: "j1", isError: true, requestId: "r1" });
    expect(result.current.count).toBe(1);
    rerender({ key: "j1", isError: false, requestId: "r2" }); // pending
    expect(result.current.count).toBe(1);
    rerender({ key: "j1", isError: true, requestId: "r2" });
    expect(result.current).toEqual({ count: 2, lastError: { status: 503 } });
  });

  it("is cleared by a successful read", () => {
    const { result, rerender } = setup({ key: "j1", isError: true, requestId: "r1" });
    rerender({ key: "j1", isError: false, requestId: "r2", fulfilledTimeStamp: 10 });
    expect(result.current).toEqual({ count: 0, lastError: undefined });
  });

  it("starts over for another job, and counts nothing with no job", () => {
    const { result, rerender } = setup({ key: "j1", isError: true, requestId: "r1" });
    rerender({ key: "j2", isError: false, requestId: "r1" });
    expect(result.current.count).toBe(0);
    rerender({ key: null, isError: true, requestId: "r9" });
    expect(result.current.count).toBe(0);
  });
});
