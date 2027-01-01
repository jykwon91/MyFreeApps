import { act, renderHook } from "@testing-library/react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { syncJob, syncSource } from "@/test/sourceSyncFixtures";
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

const WATCHED = { sourceId: "s1", jobId: "j1" };

interface Read {
  data?: SourceSyncJob;
  error?: { status: number };
  /** A request id: each poll or refetch is a new one. */
  requestId?: string;
  /** Set when a read last succeeded. */
  fulfilledTimeStamp?: number;
  isFetching?: boolean;
}

/** What the cache (and the query) hold for the watched job. */
function serve({ data, error, requestId = "r0", fulfilledTimeStamp, isFetching = false }: Read = {}) {
  m.query.mockReturnValue({ currentData: data, isFetching, refetch: m.refetch });
  m.queryState.mockReturnValue({ data, error, isError: error !== undefined, requestId, fulfilledTimeStamp });
}

const resolves = (v: unknown) => ({ unwrap: () => Promise.resolve(v) });
const rejects = (v: unknown) => ({ unwrap: () => Promise.reject(v) });
const running = () => syncJob({ status: "running", started_at: new Date().toISOString() });

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => (hidden ? "hidden" : "visible"),
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

describe("useSourceSyncJob", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.isStarting = false;
    m.refetch.mockReturnValue(resolves(undefined));
    setHidden(false);
    serve();
  });
  afterEach(() => setHidden(false));

  it("watches nothing and shows the newest job when nothing is active", () => {
    const done = syncJob({ status: "succeeded", finished_at: new Date().toISOString() });
    const { result } = renderHook(() => useSourceSyncJob(syncSource({ latest_sync_job: done })));
    expect(m.query).toHaveBeenCalledWith(skipToken, expect.anything());
    expect(result.current.job).toBe(done);
    expect(result.current.isActive).toBe(false);
  });

  it("after a reload, picks the active job back up and polls it", () => {
    const job = running();
    serve({ data: job });
    const { result } = renderHook(() => useSourceSyncJob(syncSource({ latest_sync_job: job })));
    expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 3000 });
    expect(result.current.isActive).toBe(true);
  });

  it("starts a sync, then polls the job it was given", async () => {
    m.sync.mockReturnValue(resolves(syncJob({ id: "j2" })));
    const { result } = renderHook(() => useSourceSyncJob(syncSource()));

    let ok = false;
    await act(async () => {
      ok = await result.current.startSync();
    });

    expect(ok).toBe(true);
    expect(m.sync).toHaveBeenCalledWith("s1");
    expect(m.showSuccess).toHaveBeenCalledWith("Sync started: its progress shows on this source.");
    expect(m.query).toHaveBeenLastCalledWith({ sourceId: "s1", jobId: "j2" }, { pollingInterval: 3000 });
  });

  it("does not claim 'already syncing' for a job queued a moment ago, even on a 200", async () => {
    // A double press: the second POST returns the queued job the first one made.
    m.sync.mockReturnValue(resolves(syncJob({ id: "j9", created_at: new Date(Date.now() - 1000).toISOString() })));
    const { result } = renderHook(() => useSourceSyncJob(syncSource()));
    await act(() => result.current.startSync());
    expect(m.showSuccess).toHaveBeenCalledWith("Sync started: its progress shows on this source.");
  });

  it.each([
    ["running", running()],
    ["queued well before the press", syncJob({ id: "j9", created_at: new Date(Date.now() - 60_000).toISOString() })],
  ])("says the source was already syncing when it was %s", async (_why, started) => {
    m.sync.mockReturnValue(resolves(started));
    const { result } = renderHook(() => useSourceSyncJob(syncSource()));
    await act(() => result.current.startSync());
    expect(m.showSuccess).toHaveBeenCalledWith("This source is already syncing — showing its progress.");
  });

  it("says so when the answer is the job already being watched", async () => {
    const queued = syncJob();
    serve({ data: queued });
    m.sync.mockReturnValue(resolves(queued));
    const { result } = renderHook(() => useSourceSyncJob(syncSource({ latest_sync_job: queued })));
    await act(() => result.current.startSync());
    expect(m.showSuccess).toHaveBeenCalledWith("This source is already syncing — showing its progress.");
  });

  it("reports a failure to start", async () => {
    m.sync.mockReturnValue(rejects("down"));
    const { result } = renderHook(() => useSourceSyncJob(syncSource()));
    let ok = true;
    await act(async () => {
      ok = await result.current.startSync();
    });
    expect(ok).toBe(false);
    expect(m.showError).toHaveBeenCalledWith("Could not start the sync: extracted:down");
    expect(m.query).toHaveBeenLastCalledWith(skipToken, expect.anything());
  });

  it("toasts the counts when a watched job succeeds, and stops polling", () => {
    const job = running();
    serve({ data: job });
    const { result, rerender } = renderHook(({ src }) => useSourceSyncJob(src), {
      initialProps: { src: syncSource({ latest_sync_job: job }) },
    });
    expect(m.showSuccess).not.toHaveBeenCalled();

    serve({
      data: {
        ...job,
        status: "succeeded",
        finished_at: new Date().toISOString(),
        stats: { video_count: 2, chapter_count: 4, error_count: 0, skipped_count: 1, abandoned_count: 0 },
      },
    });
    rerender({ src: syncSource({ latest_sync_job: job }) });

    expect(m.showSuccess).toHaveBeenCalledWith("Sync complete — 2 videos, 4 lineups, 1 unavailable skipped.");
    expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 0 });
    expect(result.current.isActive).toBe(false);
  });

  it("toasts a failed watched job by its code, not its message", () => {
    const queued = syncJob();
    serve({ data: queued });
    const { rerender } = renderHook(({ src }) => useSourceSyncJob(src), {
      initialProps: { src: syncSource({ latest_sync_job: queued }) },
    });
    serve({
      data: {
        ...queued,
        status: "failed",
        error_code: "stale",
        error: "anything at all",
        finished_at: new Date().toISOString(),
      },
    });
    rerender({ src: syncSource({ latest_sync_job: queued }) });
    expect(m.showError).toHaveBeenCalledWith(
      "Sync failed — The sync stopped without finishing (the server restarted).",
    );
  });

  it("does not toast a job that was already finished when first read", async () => {
    m.sync.mockReturnValue(resolves(syncJob({ id: "j3" })));
    serve({ data: syncJob({ id: "j3", status: "succeeded", finished_at: new Date().toISOString() }) });
    const { result } = renderHook(() => useSourceSyncJob(syncSource()));

    await act(() => result.current.startSync());

    expect(result.current.job?.id).toBe("j3");
    expect(m.showSuccess).toHaveBeenCalledTimes(1);
    expect(m.showError).not.toHaveBeenCalled();
  });

  it("stops polling a job that is gone (404) and shows no read error", () => {
    const job = running();
    serve({ error: { status: 404 } });
    const { result } = renderHook(() => useSourceSyncJob(syncSource({ latest_sync_job: job })));
    expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 0 });
    expect(result.current.statusUnavailable).toBe(false);
    expect(result.current.job).toBe(job);
  });

  describe("failed reads", () => {
    const src = syncSource({ latest_sync_job: running() });

    /** Serve `n` failed reads in a row, each its own request. */
    function failReads(rerender: () => void, n: number, from = 0) {
      for (let i = from; i < from + n; i += 1) {
        serve({ error: { status: 503 }, requestId: `r${i}` });
        rerender();
      }
    }

    it("stays shown while the retry is pending (no flicker), and clears on success", () => {
      serve({ error: { status: 503 }, requestId: "r1" });
      const { result, rerender } = renderHook(() => useSourceSyncJob(src));
      expect(result.current.statusUnavailable).toBe(true);

      serve({ requestId: "r2", isFetching: true }); // pending: RTK's isError is false here
      rerender();
      expect(result.current.statusUnavailable).toBe(true);

      serve({ data: running(), requestId: "r2", fulfilledTimeStamp: 1 });
      rerender();
      expect(result.current.statusUnavailable).toBe(false);
    });

    it("slows the poll after 3 failures in a row and stops it after 10", () => {
      serve();
      const { result, rerender } = renderHook(() => useSourceSyncJob(src));
      failReads(rerender, 2);
      expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 3000 });
      failReads(rerender, 1, 2);
      expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 15_000 });
      expect(result.current.statusGaveUp).toBe(false);
      failReads(rerender, 7, 3);
      expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 0 });
      expect(result.current.statusGaveUp).toBe(true);
    });

    it.each([401, 403])("stops at once on %i", (status) => {
      serve({ error: { status }, requestId: "r1" });
      const { result, rerender } = renderHook(() => useSourceSyncJob(src));
      rerender();
      expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 0 });
      expect(result.current.statusGaveUp).toBe(true);
      expect(result.current.statusUnavailable).toBe(true);
    });

    it("Check now reads again and says whether it worked", async () => {
      serve({ error: { status: 503 }, requestId: "r1" });
      const { result } = renderHook(() => useSourceSyncJob(src));
      let ok = false;
      await act(async () => {
        ok = await result.current.retryStatus();
      });
      expect(ok).toBe(true);
      m.refetch.mockReturnValue(rejects({ status: 503 }));
      await act(async () => {
        ok = await result.current.retryStatus();
      });
      expect(ok).toBe(false);
      expect(m.refetch).toHaveBeenCalledTimes(2);
    });

    it("exposes the read in flight for the Check now spinner", () => {
      serve({ error: { status: 503 }, requestId: "r1", isFetching: true });
      const { result } = renderHook(() => useSourceSyncJob(src));
      expect(result.current.isCheckingStatus).toBe(true);
    });
  });

  it("pauses polling while the tab is hidden and reads once when it shows again", () => {
    const job = running();
    serve({ data: job });
    const { rerender } = renderHook(() => useSourceSyncJob(syncSource({ latest_sync_job: job })));
    expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 3000 });

    act(() => setHidden(true));
    rerender();
    expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 0 });
    expect(m.refetch).not.toHaveBeenCalled();

    act(() => setHidden(false));
    expect(m.refetch).toHaveBeenCalledTimes(1);
    expect(m.query).toHaveBeenLastCalledWith(WATCHED, { pollingInterval: 3000 });
  });
});
