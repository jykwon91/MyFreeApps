import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useScreenshotUpload } from "../useScreenshotUpload";

const { uploadMock, showErrorMock } = vi.hoisted(() => ({
  uploadMock: vi.fn(),
  showErrorMock: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({ uploadFileToPresignedUrl: uploadMock }));
vi.mock("@platform/ui", () => ({ showError: showErrorMock }));

const target = { key: "k1", url: "https://put/1" };
const file = new File(["x"], "a.png", { type: "image/png" });

describe("useScreenshotUpload", () => {
  beforeEach(() => {
    uploadMock.mockReset();
    showErrorMock.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
  });

  it("uploads, reports progress, stores the key and shows a preview", async () => {
    uploadMock.mockImplementation(async (_url: string, _f: File, onProgress: (n: number) => void) => {
      onProgress(40);
    });
    const { result } = renderHook(() => useScreenshotUpload(async () => target));

    await act(async () => {
      await result.current.onFilesSelected([file]);
    });

    expect(uploadMock).toHaveBeenCalledWith("https://put/1", file, expect.any(Function));
    expect(result.current.key).toBe("k1");
    expect(result.current.uploaded).toBe(true);
    expect(result.current.uploading).toBe(false);
    expect(result.current.progress).toBe(40);
    expect(result.current.preview).toBe("blob:preview");
  });

  it("is uploading while the PUT is in flight", async () => {
    let finish: () => void = () => {};
    uploadMock.mockImplementation(() => new Promise<void>((r) => { finish = r; }));
    const { result } = renderHook(() => useScreenshotUpload(async () => target));

    act(() => {
      void result.current.onFilesSelected([file]);
    });
    await waitFor(() => expect(result.current.uploading).toBe(true));
    expect(result.current.uploaded).toBe(false);

    await act(async () => finish());
    await waitFor(() => expect(result.current.uploading).toBe(false));
    expect(result.current.uploaded).toBe(true);
  });

  it("toasts and clears the selection when the PUT fails", async () => {
    uploadMock.mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useScreenshotUpload(async () => target));

    await act(async () => {
      await result.current.onFilesSelected([file]);
    });

    expect(showErrorMock).toHaveBeenCalledWith("Screenshot upload failed. Please try again.");
    expect(result.current.preview).toBeNull();
    expect(result.current.key).toBeNull();
    expect(result.current.uploading).toBe(false);
  });

  it("clears the selection without the upload toast when the URL request fails", async () => {
    const { result } = renderHook(() =>
      useScreenshotUpload(async () => {
        throw new Error("no url");
      }),
    );

    await act(async () => {
      await result.current.onFilesSelected([file]);
    });

    expect(uploadMock).not.toHaveBeenCalled();
    expect(showErrorMock).not.toHaveBeenCalled();
    expect(result.current.preview).toBeNull();
  });

  it("ignores an empty selection", async () => {
    const { result } = renderHook(() => useScreenshotUpload(async () => target));
    await act(async () => {
      await result.current.onFilesSelected([]);
    });
    expect(uploadMock).not.toHaveBeenCalled();
    expect(result.current.preview).toBeNull();
  });

  it("allows a retry after a failure", async () => {
    uploadMock.mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce(undefined);
    const { result } = renderHook(() => useScreenshotUpload(async () => target));

    await act(async () => {
      await result.current.onFilesSelected([file]);
    });
    await act(async () => {
      await result.current.onFilesSelected([file]);
    });

    expect(result.current.key).toBe("k1");
  });

  it("reset clears file, key and revokes the preview URL", async () => {
    uploadMock.mockResolvedValue(undefined);
    const { result } = renderHook(() => useScreenshotUpload(async () => target));
    await act(async () => {
      await result.current.onFilesSelected([file]);
    });

    act(() => result.current.reset());

    expect(result.current.preview).toBeNull();
    expect(result.current.key).toBeNull();
    expect(result.current.uploaded).toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:preview");
  });
});
