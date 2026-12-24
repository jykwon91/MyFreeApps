import { act, renderHook } from "@testing-library/react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Source } from "@/types/source";
import type { SourceSyncJob } from "@/types/sourceSyncJob";
import { useSourceSyncJob } from "../useSourceSyncJob";

const m = vi.hoisted(() => ({
  sync: vi.fn(),
  query: vi.fn(),
  queryState: vi.fn(),
  refetch: vi.fn(),
  isStarting: false,
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("@platform/ui", () => ({
  showError: m.showError,
  showSuccess: m.showSuccess,
  extractErrorMessage: (e: unknown) => `extracted:${String(e)}`,
}));
vi.mock("@/store/sourcesApi", () => ({
  useSyncSourceMutation: () => [m.sync, { isLoading: m.isStarting }],
  useGetSyncJobQuery: m.query,
  useGetSyncJobQueryState: m.queryState,
}));

function job(overrides: Partial<SourceSyncJob> = {}): SourceSyncJob {
  return {
    id: "j1",
    source_id: "s1",
    status: "queued",
    stats: { video_count: 0, chapter_count: 0, error_count: 0 },
    error: null,
    created_at: "2026-12-24T10:00:00Z",
    started_at: null,
    finished_at: null,
    ...overrides,
  };
}

function source(latest: SourceSyncJob | null = null): Source {
  return {
    id: "s1",
    kind: "youtube_playlist",
    config_json: {},
    game_hint: null,
    map_hint: null,
    last_synced_at: null,
    created_at: "2026-12-01T00:00:00Z",
    latest_sync_job: latest,
  };
}

/** What the cache (and the query) hold for the watched job. */
function serve(data: SourceSyncJob | undefined, error?: { status: number }) {
  m.query.mockReturnValue({ currentData: data, isError: error !== undefined, error, refetch: m.refetch });
  m.queryState.mockReturnValue({ data, error });
}

const resolves = (v: unknown) => ({ unwrap: () => Promise.resolve(v) });

describe("useSourceSyncJob", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.isStarting = false;
    serve(undefined);
  });

  it("watches nothing and shows the newest job when nothing is active", () => {
    const done = job({ status: "succeeded", finished_at: "2026-12-24T10:05:00Z" });
    const { result } = renderHook(() => useSourceSyncJob(source(done)));
    expect(m.query).toHaveBeenCalledWith(skipToken, expect.anything());
    expect(result.current.job).toBe(done);
    expect(result.current.isActive).toBe(false);
  });

  it("after a reload, picks the active job back up and polls it", () => {
    const running = job({ status: "running", started_at: "2026-12-24T10:00:01Z" });
    serve(running);
    const { result } = renderHook(() => useSourceSyncJob(source(running)));
    expect(m.query).toHaveBeenLastCalledWith(
      { sourceId: "s1", jobId: "j1" },
      { pollingInterval: 3000 },
    );
    expect(result.current.isActive).toBe(true);
  });

  it("starts a sync, then polls the job it was given", async () => {
    m.sync.mockReturnValue(resolves(job({ id: "j2" })));
    const { result } = renderHook(() => useSourceSyncJob(source()));

    await act(() => result.current.startSync());

    expect(m.sync).toHaveBeenCalledWith("s1");
    expect(m.showSuccess).toHaveBeenCalledWith("Sync queued — its progress shows on this source.");
    expect(m.query).toHaveBeenLastCalledWith(
      { sourceId: "s1", jobId: "j2" },
      { pollingInterval: 3000 },
    );
  });

  it("says so when the source was already syncing", async () => {
    const running = job({ status: "running", started_at: "2026-12-24T10:00:01Z" });
    serve(running);
    m.sync.mockReturnValue(resolves(running));
    const { result } = renderHook(() => useSourceSyncJob(source(running)));
    await act(() => result.current.startSync());
    expect(m.showSuccess).toHaveBeenCalledWith(
      "This source is already syncing — showing its progress.",
    );
  });

  it("reports a failure to start", async () => {
    m.sync.mockReturnValue({ unwrap: () => Promise.reject("down") });
    const { result } = renderHook(() => useSourceSyncJob(source()));
    await act(() => result.current.startSync());
    expect(m.showError).toHaveBeenCalledWith("Could not start the sync: extracted:down");
    expect(m.query).toHaveBeenLastCalledWith(skipToken, expect.anything());
  });

  it("toasts the counts when a watched job succeeds, and stops polling", () => {
    const running = job({ status: "running", started_at: "2026-12-24T10:00:01Z" });
    serve(running);
    const { result, rerender } = renderHook(({ src }) => useSourceSyncJob(src), {
      initialProps: { src: source(running) },
    });
    expect(m.showSuccess).not.toHaveBeenCalled();

    serve({
      ...running,
      status: "succeeded",
      finished_at: "2026-12-24T10:05:00Z",
      stats: { video_count: 2, chapter_count: 4, error_count: 0 },
    });
    rerender({ src: source(running) });

    expect(m.showSuccess).toHaveBeenCalledWith("Sync complete — 2 videos, 4 lineups.");
    expect(m.query).toHaveBeenLastCalledWith(
      { sourceId: "s1", jobId: "j1" },
      { pollingInterval: 0 },
    );
    expect(result.current.isActive).toBe(false);
  });

  it("toasts the reason when a watched job fails", () => {
    const queued = job();
    serve(queued);
    const { rerender } = renderHook(({ src }) => useSourceSyncJob(src), {
      initialProps: { src: source(queued) },
    });
    serve({ ...queued, status: "failed", error: "The sync stopped without finishing.", finished_at: "2026-12-24T10:30:00Z" });
    rerender({ src: source(queued) });
    expect(m.showError).toHaveBeenCalledWith("Sync failed — The sync stopped without finishing.");
  });

  it("does not toast a job that was already finished when first read", async () => {
    m.sync.mockReturnValue(resolves(job({ id: "j3" })));
    serve(job({ id: "j3", status: "succeeded", finished_at: "2026-12-24T10:05:00Z" }));
    const { result } = renderHook(() => useSourceSyncJob(source()));

    await act(() => result.current.startSync());

    expect(result.current.job?.id).toBe("j3");
    expect(m.showSuccess).toHaveBeenCalledTimes(1);
    expect(m.showSuccess).toHaveBeenCalledWith("Sync queued — its progress shows on this source.");
    expect(m.showError).not.toHaveBeenCalled();
  });

  it("stops polling a job that is gone (404) and shows no read error", () => {
    const running = job({ status: "running", started_at: "2026-12-24T10:00:01Z" });
    serve(undefined, { status: 404 });
    const { result } = renderHook(() => useSourceSyncJob(source(running)));
    expect(m.query).toHaveBeenLastCalledWith(
      { sourceId: "s1", jobId: "j1" },
      { pollingInterval: 0 },
    );
    expect(result.current.statusUnavailable).toBe(false);
    expect(result.current.job).toBe(running);
  });

  it("shows a failed read and keeps polling; Check now refetches", () => {
    const running = job({ status: "running", started_at: "2026-12-24T10:00:01Z" });
    serve(undefined, { status: 503 });
    const { result } = renderHook(() => useSourceSyncJob(source(running)));
    expect(result.current.statusUnavailable).toBe(true);
    expect(m.query).toHaveBeenLastCalledWith(
      { sourceId: "s1", jobId: "j1" },
      { pollingInterval: 3000 },
    );
    act(() => result.current.retryStatus());
    expect(m.refetch).toHaveBeenCalledTimes(1);
  });
});
