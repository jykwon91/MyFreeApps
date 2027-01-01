// @vitest-environment jsdom
// renderHook needs a DOM; the package's own code still runs DOM-free in every other test.
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useCorrectionReport } from "../hooks/useCorrectionReport";

const api = vi.hoisted(() => ({
  send: vi.fn(),
  state: { isLoading: false },
}));

vi.mock("../store/feedbackApi", () => ({
  useReportCorrectionMutation: () => [api.send, api.state],
}));

function sends(outcome: Promise<void>): void {
  api.send.mockReturnValue({ unwrap: () => outcome });
}

describe("useCorrectionReport", () => {
  beforeEach(() => {
    api.send.mockReset();
    api.state = { isLoading: false };
    sends(Promise.resolve());
  });

  it("names the turn and the correction's position, and ends reported", async () => {
    const { result } = renderHook(() => useCorrectionReport("turn-1", 2));
    expect(result.current.status).toBe("idle");
    act(() => result.current.report());
    expect(api.send).toHaveBeenCalledWith({ turn_id: "turn-1", correction_index: 2 });
    await waitFor(() => expect(result.current.status).toBe("reported"));
  });

  it("can't be sent twice once reported", async () => {
    const { result } = renderHook(() => useCorrectionReport("turn-1", 0));
    act(() => result.current.report());
    await waitFor(() => expect(result.current.status).toBe("reported"));
    act(() => result.current.report());
    expect(api.send).toHaveBeenCalledTimes(1);
  });

  it("fails loudly and can be tried again", async () => {
    sends(Promise.reject(new Error("offline")));
    const { result } = renderHook(() => useCorrectionReport("turn-1", 0));
    act(() => result.current.report());
    await waitFor(() => expect(result.current.status).toBe("failed"));
    sends(Promise.resolve());
    act(() => result.current.report());
    await waitFor(() => expect(result.current.status).toBe("reported"));
    expect(api.send).toHaveBeenCalledTimes(2);
  });

  it("says sending while the request is in flight, and ignores a second tap", () => {
    api.state = { isLoading: true };
    const { result } = renderHook(() => useCorrectionReport("turn-1", 0));
    expect(result.current.status).toBe("sending");
    act(() => result.current.report());
    expect(api.send).not.toHaveBeenCalled();
  });
});
