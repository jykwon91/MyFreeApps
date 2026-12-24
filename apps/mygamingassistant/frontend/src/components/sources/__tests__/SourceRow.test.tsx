import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SourceRow } from "../SourceRow";
import type { Source } from "@/types/source";
import type { SourceSyncJob } from "@/types/sourceSyncJob";

const m = vi.hoisted(() => ({
  sync: {
    job: null as SourceSyncJob | null,
    isActive: false,
    isStarting: false,
    startSync: vi.fn(),
    statusUnavailable: false,
    retryStatus: vi.fn(),
  },
}));

vi.mock("@/hooks/useSourceSyncJob", () => ({ useSourceSyncJob: () => m.sync }));
vi.mock("@/store/sourcesApi", () => ({
  useDeleteSourceMutation: () => [vi.fn(), { isLoading: false }],
  useUpdateSourceMutation: () => [vi.fn(), { isLoading: false }],
  useReclassifySourceMutation: () => [vi.fn(), { isLoading: false }],
}));
vi.mock("@/components/sources/MapScopePicker", () => ({ MapScopePicker: () => null }));

const SOURCE: Source = {
  id: "s1",
  kind: "youtube_playlist",
  config_json: { url: "https://www.youtube.com/playlist?list=PL1" },
  game_hint: null,
  map_hint: null,
  last_synced_at: null,
  created_at: "2026-12-01T00:00:00Z",
  latest_sync_job: null,
};

function job(overrides: Partial<SourceSyncJob>): SourceSyncJob {
  return {
    id: "j1",
    source_id: "s1",
    status: "queued",
    stats: { video_count: 0, chapter_count: 0, error_count: 0 },
    error: null,
    created_at: new Date().toISOString(),
    started_at: null,
    finished_at: null,
    ...overrides,
  };
}

const syncButton = () => screen.getByRole("button", { name: "Sync now" });

describe("SourceRow sync", () => {
  beforeEach(() => {
    m.sync = {
      job: null,
      isActive: false,
      isStarting: false,
      startSync: vi.fn(),
      statusUnavailable: false,
      retryStatus: vi.fn(),
    };
  });

  it("starts a sync on click", () => {
    render(<SourceRow source={SOURCE} />);
    fireEvent.click(syncButton());
    expect(m.sync.startSync).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("source-sync-chip")).toBeNull();
  });

  it("disables Sync with a spinner while the request is in flight", () => {
    m.sync.isStarting = true;
    render(<SourceRow source={SOURCE} />);
    expect(syncButton()).toBeDisabled();
    expect(syncButton()).toHaveTextContent("Starting…");
  });

  it("keeps Sync disabled and shows the chip while the job runs", () => {
    m.sync.job = job({ status: "running", started_at: new Date().toISOString(), stats: { video_count: 1, chapter_count: 3, error_count: 0 } });
    m.sync.isActive = true;
    render(<SourceRow source={SOURCE} />);
    expect(syncButton()).toBeDisabled();
    expect(syncButton()).toHaveTextContent("Syncing…");
    expect(screen.getByTestId("source-sync-chip")).toHaveAttribute("data-status", "running");
    expect(screen.getByText("So far: 1 videos, 3 lineups")).toBeInTheDocument();
  });

  it("shows a failed job's reason with a Retry", () => {
    m.sync.job = job({ status: "failed", error: "Could not list the source's videos (DownloadError).", finished_at: new Date().toISOString() });
    render(<SourceRow source={SOURCE} />);
    expect(screen.getByTestId("sync-failure-notice")).toHaveTextContent(
      "Last sync failed: Could not list the source's videos (DownloadError).",
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry sync" }));
    expect(m.sync.startSync).toHaveBeenCalledTimes(1);
    expect(syncButton()).not.toBeDisabled();
  });

  it("shows no failure notice for a succeeded job", () => {
    m.sync.job = job({ status: "succeeded", started_at: new Date().toISOString(), finished_at: new Date().toISOString() });
    render(<SourceRow source={SOURCE} />);
    expect(screen.queryByTestId("sync-failure-notice")).toBeNull();
    expect(screen.getByTestId("source-sync-chip")).toHaveTextContent("Succeeded");
  });

  it("shows a succeeded job's counts, not the source's older stored ones", () => {
    m.sync.job = job({
      status: "succeeded",
      started_at: new Date().toISOString(),
      finished_at: new Date().toISOString(),
      stats: { video_count: 7, chapter_count: 9, error_count: 0 },
    });
    const stored = { ...SOURCE, config_json: { ...SOURCE.config_json, last_sync_stats: { video_count: 1, chapter_count: 1, error_count: 0 } } };
    render(<SourceRow source={stored} />);
    expect(screen.getByText("7 videos")).toBeInTheDocument();
    expect(screen.queryByText("1 videos")).toBeNull();
  });

  it("shows no counts beside a failed job", () => {
    m.sync.job = job({ status: "failed", error: "x", finished_at: new Date().toISOString() });
    const stored = { ...SOURCE, config_json: { ...SOURCE.config_json, last_sync_stats: { video_count: 1, chapter_count: 1, error_count: 0 } } };
    render(<SourceRow source={stored} />);
    expect(screen.queryByText("1 videos")).toBeNull();
  });

  it("says when the sync's status can't be read, with Check now", () => {
    m.sync.job = job({ status: "running", started_at: new Date().toISOString() });
    m.sync.isActive = true;
    m.sync.statusUnavailable = true;
    render(<SourceRow source={SOURCE} />);
    expect(screen.getByTestId("sync-status-unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Check now" }));
    expect(m.sync.retryStatus).toHaveBeenCalledTimes(1);
  });
});
