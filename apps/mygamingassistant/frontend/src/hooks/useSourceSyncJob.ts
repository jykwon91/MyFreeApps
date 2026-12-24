import { useCallback, useEffect, useRef, useState } from "react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { extractErrorMessage, showError, showSuccess } from "@platform/ui";
import { SYNC_ALREADY_QUEUED_SKEW_MS, SYNC_JOB_STOP_AFTER_FAILURES } from "@/constants/sourceSyncJob";
import { useRefetchOnFocus } from "@/games/wow-forever/hooks/featureRequests/useRefetchOnFocus";
import { useConsecutiveReadFailures } from "@/hooks/useConsecutiveReadFailures";
import { useDocumentVisible } from "@/hooks/useDocumentVisible";
import { isAuthFailure } from "@/lib/httpStatus";
import { isNotFound } from "@/lib/isNotFound";
import { isActiveSyncJob } from "@/lib/sourceSyncJobStatus";
import { syncJobPollInterval } from "@/lib/syncJobPollInterval";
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
  /** Start a sync; resolves true once one is queued or found running. */
  startSync: () => Promise<boolean>;
  /** Reads of the watched job are failing (other than "gone"). Stays set until one succeeds. */
  statusUnavailable: boolean;
  /** Reads have stopped (too many failures in a row, or not signed in/allowed): only Check now reads. */
  statusGaveUp: boolean;
  /** The watched job is being read. */
  isCheckingStatus: boolean;
  /** Read the watched job now; resolves true if the read succeeded. */
  retryStatus: () => Promise<boolean>;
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
 * every SYNC_JOB_POLL_MS while queued/running and the tab is showing, and once
 * when the tab shows again. Reads stop once it has finished or is gone (404:
 * the list is re-read instead, by the API slice). Failed reads slow the poll
 * after SYNC_JOB_SLOW_AFTER_FAILURES and stop it after
 * SYNC_JOB_STOP_AFTER_FAILURES, or at once on 401/403. When a watched job is
 * seen going from active to finished, its result is toasted; a job that was
 * already finished when first read is only shown.
 */
export function useSourceSyncJob(source: Source): SourceSyncJobState {
  const [syncSource, { isLoading: isStarting }] = useSyncSourceMutation();
  const [startedJobId, setStartedJobId] = useState<string | null>(null);
  const visible = useDocumentVisible();

  const latest = source.latest_sync_job;
  const watchedId = latest && isActiveSyncJob(latest.status) ? latest.id : startedJobId;

  const jobArg = watchedId ? { sourceId: source.id, jobId: watchedId } : skipToken;
  // The cached reads decide the polling: stop once the job is finished or
  // gone, slow down or stop after failed reads.
  const { data: cached, error: cachedError, isError: cachedIsError, requestId, fulfilledTimeStamp } =
    useGetSyncJobQueryState(jobArg);
  const { count: failedReads, lastError } = useConsecutiveReadFailures(watchedId, {
    isError: cachedIsError,
    error: cachedError,
    requestId,
    fulfilledTimeStamp,
  });
  const gaveUp = failedReads >= SYNC_JOB_STOP_AFTER_FAILURES || isAuthFailure(lastError);

  const settled = (cached !== undefined && !isActiveSyncJob(cached.status)) || isNotFound(cachedError);
  const wantsReads = watchedId !== null && !settled && !gaveUp;
  const pollingInterval = syncJobPollInterval(wantsReads, visible, failedReads);
  const { currentData, isFetching, refetch } = useGetSyncJobQuery(jobArg, { pollingInterval });
  const current = currentData ?? null;

  const refetchJob = useCallback(() => {
    void refetch();
  }, [refetch]);
  useRefetchOnFocus(refetchJob, wantsReads);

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
    const requestedAt = Date.now();
    try {
      const started = await syncSource(source.id).unwrap();
      // Only claim "already syncing" when it is provable: a 200 can also carry
      // a job queued a moment ago by a double press.
      const alreadyRunning =
        started.status === "running" ||
        started.id === watchedId ||
        Date.parse(started.created_at) < requestedAt - SYNC_ALREADY_QUEUED_SKEW_MS;
      setStartedJobId(started.id);
      showSuccess(
        alreadyRunning
          ? "This source is already syncing — showing its progress."
          : "Sync started: its progress shows on this source.",
      );
      return true;
    } catch (err: unknown) {
      showError(`Could not start the sync: ${extractErrorMessage(err)}`);
      return false;
    }
  }, [syncSource, source.id, watchedId]);

  const retryStatus = useCallback(async () => {
    try {
      await refetch().unwrap();
      return true;
    } catch {
      return false;
    }
  }, [refetch]);

  return {
    job,
    isActive,
    isStarting,
    startSync,
    statusUnavailable: watchedId !== null && failedReads > 0 && !isNotFound(lastError),
    statusGaveUp: watchedId !== null && gaveUp,
    isCheckingStatus: isFetching,
    retryStatus,
  };
}
