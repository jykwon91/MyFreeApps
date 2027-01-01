import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SourceRow } from "../SourceRow";
import { syncJob, syncSource } from "@/test/sourceSyncFixtures";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

const m = vi.hoisted(() => ({
  sync: {} as {
    job: SourceSyncJob | null;
    isActive: boolean;
    isStarting: boolean;
    startSync: ReturnType<typeof vi.fn>;
    statusUnavailable: boolean;
    statusGaveUp: boolean;
    isCheckingStatus: boolean;
    retryStatus: ReturnType<typeof vi.fn>;
  },
  deleteSource: vi.fn(),
  reclassify: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("@/hooks/useSourceSyncJob", () => ({ useSourceSyncJob: () => m.sync }));
vi.mock("@/store/sourcesApi", () => ({
  useDeleteSourceMutation: () => [m.deleteSource, { isLoading: false }],
  useUpdateSourceMutation: () => [vi.fn(), { isLoading: false }],
  useReclassifySourceMutation: () => [m.reclassify, { isLoading: false }],
}));
vi.mock("@/components/sources/MapScopePicker", () => ({ MapScopePicker: () => null }));
vi.mock("@platform/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui")>()),
  showError: m.showError,
  showSuccess: m.showSuccess,
}));

const SOURCE = syncSource();
const NAME = "https://www.youtube.com/playlist?list=PL1";
const now = () => new Date().toISOString();

const syncButton = () => screen.getByRole("button", { name: /^(Sync now|Starting…|Syncing…): / });

beforeEach(() => {
  vi.clearAllMocks();
  m.sync = {
    job: null,
    isActive: false,
    isStarting: false,
    startSync: vi.fn().mockResolvedValue(true),
    statusUnavailable: false,
    statusGaveUp: false,
    isCheckingStatus: false,
    retryStatus: vi.fn().mockResolvedValue(true),
  };
});

describe("SourceRow sync", () => {
  it("starts a sync on click; the button is named for its source", () => {
    render(<SourceRow source={SOURCE} />);
    expect(syncButton()).toHaveAccessibleName(expect.stringMatching(/^Sync now: .*PL1/));
    fireEvent.click(syncButton());
    expect(m.sync.startSync).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("source-sync-chip")).toBeNull();
  });

  it("disables Sync with a spinner while the request is in flight; the busy text is its name", () => {
    m.sync.isStarting = true;
    render(<SourceRow source={SOURCE} />);
    expect(syncButton()).toBeDisabled();
    expect(syncButton()).toHaveTextContent("Starting…");
    expect(syncButton()).toHaveAccessibleName(expect.stringMatching(/^Starting…: /));
  });

  it("keeps Sync disabled and shows the chip while the job runs", () => {
    m.sync.job = syncJob({ status: "running", started_at: now(), stats: { video_count: 1, chapter_count: 3, error_count: 0, skipped_count: 0, abandoned_count: 0 } });
    m.sync.isActive = true;
    render(<SourceRow source={SOURCE} />);
    expect(syncButton()).toBeDisabled();
    expect(syncButton()).toHaveAccessibleName(expect.stringMatching(/^Syncing…: /));
    expect(screen.getByTestId("source-sync-chip")).toHaveAttribute("data-status", "running");
    expect(screen.getByText("So far: 1 videos, 3 lineups")).toBeInTheDocument();
  });

  it("shows a failed job's plain reason by its code, its detail, and a Retry", () => {
    m.sync.job = syncJob({
      status: "failed",
      error_code: "list_failed",
      error: "Could not list the source's videos (DownloadError).",
      finished_at: now(),
    });
    render(<SourceRow source={SOURCE} />);
    const notice = screen.getByTestId("sync-failure-notice");
    expect(notice).toHaveTextContent("Last sync failed just now: YouTube didn't return this source's video list.");
    expect(notice).toHaveTextContent("Details: Could not list the source's videos (DownloadError).");
    fireEvent.click(screen.getByRole("button", { name: "Retry sync" }));
    expect(m.sync.startSync).toHaveBeenCalledTimes(1);
  });

  it("offers Edit scope, not Retry, for an unusable scope", () => {
    m.sync.job = syncJob({ status: "failed", error_code: "scope_invalid", error: "x", finished_at: now() });
    render(<SourceRow source={SOURCE} />);
    expect(screen.queryByRole("button", { name: "Retry sync" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Edit scope" }));
    expect(screen.getByRole("button", { name: "Save scope" })).toBeInTheDocument();
  });

  it("offers no Retry when the source was deleted", () => {
    m.sync.job = syncJob({ status: "failed", error_code: "source_deleted", error: "x", finished_at: now() });
    render(<SourceRow source={SOURCE} />);
    expect(screen.getByTestId("sync-failure-notice")).toHaveTextContent("The source was deleted");
    expect(screen.queryByRole("button", { name: "Retry sync" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Edit scope" })).toBeNull();
  });

  it("moves focus to the chip when Retry makes the notice go away", async () => {
    m.sync.job = syncJob({ status: "failed", error_code: "stale", error: "x", finished_at: now() });
    const { rerender } = render(<SourceRow source={SOURCE} />);
    const retry = screen.getByRole("button", { name: "Retry sync" });
    retry.focus();
    m.sync.startSync.mockImplementation(async () => {
      m.sync.job = syncJob({ id: "j2" });
      rerender(<SourceRow source={SOURCE} />);
      return true;
    });

    await act(async () => fireEvent.click(retry));

    expect(screen.queryByTestId("sync-failure-notice")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("source-sync-chip")).toHaveFocus());
  });

  it("leaves focus on Retry when the retry fails (the notice stays)", async () => {
    m.sync.job = syncJob({ status: "failed", error_code: "stale", error: "x", finished_at: now() });
    m.sync.startSync.mockResolvedValue(false);
    render(<SourceRow source={SOURCE} />);
    const retry = screen.getByRole("button", { name: "Retry sync" });
    retry.focus();
    await act(async () => fireEvent.click(retry));
    expect(retry).toHaveFocus();
  });

  it("shows no failure notice for a succeeded job", () => {
    m.sync.job = syncJob({ status: "succeeded", started_at: now(), finished_at: now() });
    render(<SourceRow source={SOURCE} />);
    expect(screen.queryByTestId("sync-failure-notice")).toBeNull();
    expect(screen.getByTestId("source-sync-chip")).toHaveTextContent("Succeeded");
  });

  it("shows a succeeded job's counts, not the source's older stored ones", () => {
    m.sync.job = syncJob({
      status: "succeeded",
      started_at: now(),
      finished_at: now(),
      stats: { video_count: 7, chapter_count: 9, error_count: 0, skipped_count: 2, abandoned_count: 0 },
    });
    const stored = syncSource({
      config_json: { ...SOURCE.config_json, last_sync_stats: { video_count: 1, chapter_count: 1, error_count: 0 } },
    });
    render(<SourceRow source={stored} />);
    expect(screen.getByText("7 videos")).toBeInTheDocument();
    expect(screen.getByText("2 unavailable skipped")).toBeInTheDocument();
    expect(screen.queryByText("1 videos")).toBeNull();
  });

  it("shows how many chapters a succeeded job abandoned", () => {
    m.sync.job = syncJob({
      status: "succeeded",
      started_at: now(),
      finished_at: now(),
      stats: { video_count: 1, chapter_count: 1, error_count: 0, skipped_count: 0, abandoned_count: 2 },
    });
    render(<SourceRow source={SOURCE} />);
    expect(screen.getByText("2 chapters abandoned")).toBeInTheDocument();
  });

  it("shows the chapters a failed job abandoned, and nothing else of its counts", () => {
    m.sync.job = syncJob({
      status: "failed",
      error_code: "all_videos_failed",
      error: "x",
      finished_at: now(),
      stats: { video_count: 0, chapter_count: 0, error_count: 1, skipped_count: 0, abandoned_count: 1 },
    });
    render(<SourceRow source={SOURCE} />);
    expect(screen.getByText("1 chapter abandoned")).toBeInTheDocument();
    expect(screen.getByText(/retry with reset-ingestion-chapter/)).toBeInTheDocument();
    expect(screen.queryByText("0 videos")).toBeNull();
  });

  it("shows no abandoned line when the sync abandoned none", () => {
    m.sync.job = syncJob({ status: "succeeded", started_at: now(), finished_at: now() });
    render(<SourceRow source={SOURCE} />);
    expect(screen.queryByText(/abandoned/)).toBeNull();
    expect(screen.queryByText(/reset-ingestion-chapter/)).toBeNull();
  });

  it("shows no counts beside a failed job", () => {
    m.sync.job = syncJob({ status: "failed", error_code: "stale", error: "x", finished_at: now() });
    const stored = syncSource({
      config_json: { ...SOURCE.config_json, last_sync_stats: { video_count: 1, chapter_count: 1, error_count: 0 } },
    });
    render(<SourceRow source={stored} />);
    expect(screen.queryByText("1 videos")).toBeNull();
  });

  it("says when the sync's status can't be read, as a status, with Check now", async () => {
    m.sync.job = syncJob({ status: "running", started_at: now() });
    m.sync.isActive = true;
    m.sync.statusUnavailable = true;
    const { rerender } = render(<SourceRow source={SOURCE} />);
    const notice = screen.getByTestId("sync-status-unavailable");
    expect(notice).toHaveAttribute("role", "status");
    expect(notice).toHaveTextContent("It keeps trying.");

    const check = screen.getByRole("button", { name: "Check now" });
    check.focus();
    m.sync.retryStatus.mockImplementation(async () => {
      m.sync.statusUnavailable = false;
      rerender(<SourceRow source={SOURCE} />);
      return true;
    });
    await act(async () => fireEvent.click(check));

    expect(screen.queryByTestId("sync-status-unavailable")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("source-sync-chip")).toHaveFocus());
  });

  it("says when it stopped checking, and spins Check now while a read is in flight", () => {
    m.sync.job = syncJob({ status: "running", started_at: now() });
    m.sync.statusUnavailable = true;
    m.sync.statusGaveUp = true;
    m.sync.isCheckingStatus = true;
    render(<SourceRow source={SOURCE} />);
    expect(screen.getByTestId("sync-status-unavailable")).toHaveTextContent("it stopped checking");
    expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled();
  });
});

describe("SourceRow delete", () => {
  const openConfirm = () => fireEvent.click(screen.getByRole("button", { name: `Delete ${NAME}` }));

  it("asks first, and does nothing on cancel", () => {
    render(<SourceRow source={SOURCE} />);
    openConfirm();
    expect(screen.getByText("Remove this source?")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(m.deleteSource).not.toHaveBeenCalled();
  });

  it("removes the source on confirm", async () => {
    m.deleteSource.mockReturnValue({ unwrap: () => Promise.resolve() });
    render(<SourceRow source={SOURCE} />);
    openConfirm();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remove" })));
    expect(m.deleteSource).toHaveBeenCalledWith("s1");
    expect(m.showSuccess).toHaveBeenCalledWith("Source removed.");
    expect(screen.queryByText("Remove this source?")).toBeNull();
  });

  it("says so when removing fails, and keeps the dialog open", async () => {
    m.deleteSource.mockReturnValue({ unwrap: () => Promise.reject(new Error("down")) });
    render(<SourceRow source={SOURCE} />);
    openConfirm();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remove" })));
    expect(m.showError).toHaveBeenCalledWith("Failed to remove source.");
    expect(screen.getByText("Remove this source?")).toBeInTheDocument();
  });
});

describe("SourceRow reclassify", () => {
  it("toasts the result after confirming", async () => {
    m.reclassify.mockReturnValue({ unwrap: () => Promise.resolve({ total: 3, reclassified: 3, failed: 0 }) });
    render(<SourceRow source={SOURCE} />);
    fireEvent.click(screen.getByRole("button", { name: `Reclassify pending: ${NAME}` }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Reclassify" })));
    expect(m.reclassify).toHaveBeenCalledWith("s1");
    expect(m.showSuccess).toHaveBeenCalledWith("Reclassified 3 of 3 pending lineups.");
  });
});
