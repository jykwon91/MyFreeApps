import { useCallback, useEffect, useRef, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { extractErrorMessage, showError, showSuccess } from "@platform/ui";
import { SYNC_JOB_POLL_MS } from "@/constants/sourceSyncJob";
import { isNotFound } from "@/lib/isNotFound";
import { isActiveSyncJob } from "@/lib/sourceSyncJobStatus";
import { syncJobOutcome } from "@/lib/syncResult";
import {
  useGetSyncJobQuery,
  useGetSyncJobQueryState,
  useSyncSourceMutation,
} from "@/store/sourcesApi";
import type { Source } from "@/types/source";
import type { SourceSyncJob } from "@/types/sourceSyncJob";
import type { SourceSyncJobStatus } from "@/types/sourceSyncJobStatus";

interface SourceSyncJobState {
  /** The job the row shows: the one being watched, else the source's newest. */
  job: SourceSyncJob | null;
  /** Queued or running: Sync is unavailable. */
  isActive: boolean;
  /** The Sync request is in flight. */
  isStarting: boolean;
  startSync: () => Promise<void>;
  /** The last read of the watched job failed (other than "gone"); its poll retries. */
  statusUnavailable: boolean;
  retryStatus: () => void;
}

interface SeenStatus {
  id: string;
  status: SourceSyncJobStatus;
}

/**
 * A source's sync: start it, and follow its job until it finishes.
 *
 * The job watched is the source's active one from the list (so a reload picks
 * a running sync back up) or the one this page just started. It is re-read
 * every SYNC_JOB_POLL_MS while queued/running, and not once it has finished or
 * is gone (404: the list is re-read instead, by the API slice). When a watched
 * job is seen going from active to finished, its result is toasted; a job that
 * was already finished when first read is only shown.
 */
export function useSourceSyncJob(source: Source): SourceSyncJobState {
  const [syncSource, { isLoading: isStarting }] = useSyncSourceMutation();
  const [startedJobId, setStartedJobId] = useState<string | null>(null);

  const latest = source.latest_sync_job;
  const watchedId = latest && isActiveSyncJob(latest.status) ? latest.id : startedJobId;

  const jobArg = watchedId ? { sourceId: source.id, jobId: watchedId } : skipToken;
  // The cached copy decides whether to keep polling: once it is finished or gone, stop.
  const { data: cached, error: cachedError } = useGetSyncJobQueryState(jobArg);
  const stopPolling = (cached !== undefined && !isActiveSyncJob(cached.status)) || isNotFound(cachedError);
  const { currentData, isError, error, refetch } = useGetSyncJobQuery(jobArg, {
    pollingInterval: stopPolling ? 0 : SYNC_JOB_POLL_MS,
  });
  const current = currentData ?? null;

  const seen = useRef<SeenStatus | null>(null);
  useEffect(() => {
    if (!current) return;
    const previous = seen.current;
    seen.current = { id: current.id, status: current.status };
    const justFinished =
      previous?.id === current.id &&
      isActiveSyncJob(previous.status) &&
      !isActiveSyncJob(current.status);
    if (!justFinished) return;
    const { ok, msg } = syncJobOutcome(current);
    (ok ? showSuccess : showError)(msg);
  }, [current]);

  const job = current ?? latest;
  const isActive = job !== null && isActiveSyncJob(job.status);

  const startSync = useCallback(async () => {
    try {
      const started = await syncSource(source.id).unwrap();
      const alreadyRunning = started.id === watchedId || started.status === "running";
      setStartedJobId(started.id);
      showSuccess(
        alreadyRunning
          ? "This source is already syncing — showing its progress."
          : "Sync queued — its progress shows on this source.",
      );
    } catch (err: unknown) {
      showError(`Could not start the sync: ${extractErrorMessage(err)}`);
    }
  }, [syncSource, source.id, watchedId]);

  const retryStatus = useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    job,
    isActive,
    isStarting,
    startSync,
    statusUnavailable: watchedId !== null && isError && !isNotFound(error),
    retryStatus,
  };
}
