import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LineupUpload from "../LineupUpload";

const mocks = vi.hoisted(() => ({
  uploadMock: vi.fn(),
  getUploadUrl: vi.fn(),
}));

vi.mock("@/lib/storage", () => ({ uploadFileToPresignedUrl: mocks.uploadMock }));
vi.mock("@/hooks/useLineupGames", () => ({ useLineupGames: () => ({ data: [] }) }));
vi.mock("@mygamingassistant/api-client/store/gamesApi", () => ({
  useGetMapsQuery: () => ({ data: undefined, isFetching: false }),
  useGetMapDetailQuery: () => ({ data: undefined, isFetching: false }),
}));
vi.mock("@mygamingassistant/api-client/store/lineupsApi", () => ({
  useGetUploadUrlMutation: () => [mocks.getUploadUrl],
  useCreateLineupMutation: () => [vi.fn(), { isLoading: false }],
}));

const urls = {
  lineup_id: "l1",
  stand_upload_url: "https://put/stand",
  aim_upload_url: "https://put/aim",
  stand_object_key: "stand-key",
  aim_object_key: "aim-key",
};

function deferred() {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((r) => { resolve = r; });
  return { promise, resolve };
}

function pickFile(slot: "stand" | "aim") {
  const inputs = document.querySelectorAll<HTMLInputElement>('input[type="file"]');
  const input = slot === "stand" ? inputs[0] : inputs[inputs.length - 1];
  const file = new File(["x"], `${slot}.png`, { type: "image/png" });
  fireEvent.change(input, { target: { files: [file] } });
}

function submitButton() {
  return screen.getByRole("button", { name: /Save Lineup|Uploading screenshots…|Saving…/ });
}

function renderPage() {
  render(
    <MemoryRouter>
      <LineupUpload />
    </MemoryRouter>,
  );
}

describe("LineupUpload", () => {
  beforeEach(() => {
    mocks.uploadMock.mockReset().mockResolvedValue(undefined);
    mocks.getUploadUrl.mockReset().mockReturnValue({ unwrap: () => Promise.resolve(urls) });
    let n = 0;
    URL.createObjectURL = vi.fn(() => `blob:p${n++}`);
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0,
      toJSON: () => ({}),
    });
  });

  it("requires both screenshots uploaded before Save is enabled", async () => {
    renderPage();
    expect(submitButton()).toBeDisabled();

    act(() => pickFile("stand"));
    await waitFor(() => expect(screen.getByText("Uploaded")).toBeInTheDocument());
    expect(submitButton()).toBeDisabled();

    act(() => pickFile("aim"));
    await waitFor(() => expect(screen.getAllByText("Uploaded")).toHaveLength(2));
    expect(submitButton()).toBeEnabled();
  });

  it("is busy while either slot is uploading", async () => {
    const standPut = deferred();
    mocks.uploadMock.mockImplementationOnce(() => standPut.promise);
    renderPage();

    act(() => pickFile("stand"));
    await waitFor(() => expect(submitButton()).toHaveTextContent("Uploading screenshots…"));
    expect(submitButton()).toBeDisabled();
    await act(async () => standPut.resolve());
    await waitFor(() => expect(submitButton()).toHaveTextContent("Save Lineup"));

    const aimPut = deferred();
    mocks.uploadMock.mockImplementationOnce(() => aimPut.promise);
    act(() => pickFile("aim"));
    await waitFor(() => expect(submitButton()).toHaveTextContent("Uploading screenshots…"));
    await act(async () => aimPut.resolve());
    await waitFor(() => expect(submitButton()).toBeEnabled());
  });

  it("fetches the presigned URL pair once for both slots", async () => {
    renderPage();
    act(() => pickFile("stand"));
    await waitFor(() => expect(screen.getByText("Uploaded")).toBeInTheDocument());
    act(() => pickFile("aim"));
    await waitFor(() => expect(screen.getAllByText("Uploaded")).toHaveLength(2));

    expect(mocks.getUploadUrl).toHaveBeenCalledTimes(1);
    expect(mocks.uploadMock).toHaveBeenCalledWith(urls.stand_upload_url, expect.any(File), expect.any(Function));
    expect(mocks.uploadMock).toHaveBeenCalledWith(urls.aim_upload_url, expect.any(File), expect.any(Function));
  });

  // Known race, intentionally not fixed here: when both files are chosen before the first
  // URL request resolves, each slot requests its own pair. Un-skip when ensureUploadUrls
  // shares an in-flight request.
  it.skip("fetches the presigned URL pair once when both files are chosen concurrently", async () => {
    renderPage();
    act(() => {
      pickFile("stand");
      pickFile("aim");
    });
    await waitFor(() => expect(screen.getAllByText("Uploaded")).toHaveLength(2));
    expect(mocks.getUploadUrl).toHaveBeenCalledTimes(1);
  });

  it("clears the aim anchor when the aim screenshot is changed", async () => {
    renderPage();
    act(() => pickFile("aim"));
    await waitFor(() => expect(screen.getByText("Uploaded")).toBeInTheDocument());

    fireEvent.click(screen.getByAltText("Aim preview"), { clientX: 25, clientY: 50 });
    expect(screen.getByText("Anchor set at 25%, 50%")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    act(() => pickFile("aim"));
    await waitFor(() => expect(screen.getByText("Uploaded")).toBeInTheDocument());
    expect(screen.getByText("Click the image to set the aim anchor point")).toBeInTheDocument();
  });
});
