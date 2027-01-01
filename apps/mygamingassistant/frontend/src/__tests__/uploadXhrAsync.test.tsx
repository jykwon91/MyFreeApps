/**
 * Presigned-PUT uploads must open their XMLHttpRequest with the explicit async argument.
 * The Discord Embedded App SDK patches XMLHttpRequest.open, and a two-argument call
 * through the patch runs the request synchronously, freezing the Activity during the upload.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeXhr } from "@/test-support/fakeXhr";

const { requestUrl, confirmUpload } = vi.hoisted(() => ({
  requestUrl: vi.fn(),
  confirmUpload: vi.fn(),
}));

vi.mock("@mygamingassistant/api-client/store/lineupsApi", () => ({
  useRequestPaneUploadUrlMutation: () => [requestUrl],
  useConfirmPaneUploadMutation: () => [confirmUpload],
}));

import { usePaneUpload } from "@/hooks/usePaneUpload";
import { uploadFileToPresignedUrl } from "@/lib/storage";

const UPLOAD_URL = "https://storage.example/put?sig=1";

beforeEach(() => {
  FakeXhr.reset();
  vi.stubGlobal("XMLHttpRequest", FakeXhr);
  requestUrl.mockReturnValue({ unwrap: async () => ({ upload_url: UPLOAD_URL, object_key: "k1" }) });
  confirmUpload.mockReturnValue({ unwrap: async () => ({}) });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("uploadFileToPresignedUrl", () => {
  it("opens the PUT asynchronously", async () => {
    await uploadFileToPresignedUrl(UPLOAD_URL, new File(["x"], "a.png", { type: "image/png" }));

    expect(FakeXhr.instances).toHaveLength(1);
    expect(FakeXhr.instances[0]!.openArgs).toEqual(["PUT", UPLOAD_URL, true]);
  });
});

describe("usePaneUpload", () => {
  it("opens the PUT asynchronously", async () => {
    const { result } = renderHook(() => usePaneUpload());

    await act(async () => {
      await result.current.upload({
        lineupId: "l1",
        pane: "stand",
        file: new File(["x"], "a.png", { type: "image/png" }),
      });
    });

    expect(FakeXhr.instances).toHaveLength(1);
    expect(FakeXhr.instances[0]!.openArgs).toEqual(["PUT", UPLOAD_URL, true]);
    expect(confirmUpload).toHaveBeenCalledOnce();
  });
});
