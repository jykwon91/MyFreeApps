import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { EntryCreateRequest } from "@myquicklist/api-client/types/entry/entry-create-request";

const capture = vi.fn();
const showError = vi.fn();

vi.mock("@myquicklist/api-client/store/entriesApi", () => ({
  useCaptureEntryMutation: () => [capture, { isLoading: false }],
}));

vi.mock("@platform/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@platform/ui")>();
  return { ...actual, useToast: () => ({ showError, showSuccess: vi.fn() }) };
});

import { useCaptureEntry } from "@/hooks/useCaptureEntry";

function answers(...outcomes: boolean[]) {
  for (const ok of outcomes) {
    capture.mockImplementationOnce(() => ({
      unwrap: () => (ok ? Promise.resolve({}) : Promise.reject(new Error("offline"))),
    }));
  }
}

function sent(call: number): EntryCreateRequest {
  return capture.mock.calls[call]![0] as EntryCreateRequest;
}

beforeEach(() => {
  capture.mockReset();
  showError.mockReset();
});

describe("useCaptureEntry", () => {
  it("sends the same client_id and capture time again after a failed save", async () => {
    answers(false, true);
    const { result } = renderHook(() => useCaptureEntry());
    await act(async () => expect(await result.current.save(" eggs ")).toBe(false));
    expect(showError).toHaveBeenCalledWith(
      "Couldn't save. Your note is still in the box, so press Save to try again.",
    );
    await act(async () => expect(await result.current.save("eggs")).toBe(true));
    expect(sent(0).text).toBe("eggs");
    expect(sent(1).client_id).toBe(sent(0).client_id);
    expect(sent(1).captured_at).toBe(sent(0).captured_at);
  });

  it("makes a new capture once one is saved, or when the words change", async () => {
    answers(true, false, true);
    const { result } = renderHook(() => useCaptureEntry());
    await act(async () => void (await result.current.save("one")));
    await act(async () => void (await result.current.save("two")));
    await act(async () => void (await result.current.save("two, edited")));
    const ids = [0, 1, 2].map((call) => sent(call).client_id);
    expect(new Set(ids).size).toBe(3);
  });

  it("sends nothing for blank words", async () => {
    const { result } = renderHook(() => useCaptureEntry());
    await act(async () => expect(await result.current.save("   ")).toBe(false));
    expect(capture).not.toHaveBeenCalled();
  });
});
