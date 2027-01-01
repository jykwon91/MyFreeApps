import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";

const save = vi.fn();
const showError = vi.fn();

vi.mock("@myquicklist/api-client/hooks/useCaptureEntry", () => ({
  useCaptureEntry: () => ({ save, isSaving: false }),
}));

vi.mock("@platform/ui", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@platform/ui")>();
  return { ...actual, useToast: () => ({ showError, showSuccess: vi.fn() }) };
});

import { usePageCaptureEntry } from "@/hooks/usePageCaptureEntry";

beforeEach(() => {
  save.mockReset();
  showError.mockReset();
});

describe("usePageCaptureEntry", () => {
  it("says so in a toast when a save fails", async () => {
    save.mockResolvedValueOnce(null);
    const { result } = renderHook(() => usePageCaptureEntry());
    await act(async () => expect(await result.current.save("eggs")).toBe(false));
    expect(showError).toHaveBeenCalledWith("Couldn't save. Your note is still in the box, so press Save to try again.");
  });

  it("stays quiet when it saved", async () => {
    save.mockResolvedValueOnce({ id: "e1" });
    const { result } = renderHook(() => usePageCaptureEntry());
    await act(async () => expect(await result.current.save("eggs")).toBe(true));
    expect(showError).not.toHaveBeenCalled();
  });
});
