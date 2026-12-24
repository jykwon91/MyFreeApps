/**
 * RTK Query slice for source management endpoints.
 *
 * Tags:
 *   Source      — individual source by id
 *   SourceList  — list queries (invalidated by create/delete, and when a
 *                 sync job is read finished: its source's last sync changed)
 */
import { baseApi } from "@platform/ui";
import { isNotFound } from "@/lib/isNotFound";
import { isActiveSyncJob } from "@/lib/sourceSyncJobStatus";
import type {
  ReclassifySourceResult,
  Source,
  SourceCreate,
  SourceUpdate,
} from "@/types/source";
import type { SourceSyncJob } from "@/types/sourceSyncJob";
import type { SyncJobRef } from "@/types/syncJobRef";

// "PendingLineups" is owned by lineupsApi; we declare it here too so the bulk
// reclassify mutation can invalidate the review queue across slices.
const sourcesBaseApi = baseApi.enhanceEndpoints({
  addTagTypes: ["Source", "SourceList", "PendingLineups"],
});

const sourcesApi = sourcesBaseApi.injectEndpoints({
  endpoints: (build) => ({
    getSources: build.query<Source[], void>({
      query: () => ({ url: "/sources", method: "GET" }),
      providesTags: ["SourceList"],
    }),

    getSource: build.query<Source, string>({
      query: (id) => ({ url: `/sources/${id}`, method: "GET" }),
      providesTags: (_result, _err, id) => [{ type: "Source", id }],
    }),

    createSource: build.mutation<Source, SourceCreate>({
      query: (payload) => ({
        url: "/sources",
        method: "POST",
        data: payload,
      }),
      invalidatesTags: ["SourceList"],
    }),

    deleteSource: build.mutation<void, string>({
      query: (id) => ({ url: `/sources/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, _err, id) => [
        { type: "Source", id },
        "SourceList",
      ],
    }),

    // 202 queues a job; 200 returns the one already queued/running. Either
    // way the job is put in the getSyncJob cache so its chip shows at once, and
    // the list is refreshed: it now carries the job as latest_sync_job, so the
    // row keeps following it after the page is left and opened again.
    syncSource: build.mutation<SourceSyncJob, string>({
      query: (id) => ({ url: `/sources/${id}/sync`, method: "POST" }),
      invalidatesTags: ["SourceList"],
      async onQueryStarted(sourceId, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            sourcesApi.util.upsertQueryData(
              "getSyncJob",
              { sourceId, jobId: data.id },
              data,
            ),
          );
        } catch {
          // The caller's unwrap() reports the failure.
        }
      },
    }),

    getSyncJob: build.query<SourceSyncJob, SyncJobRef>({
      query: ({ sourceId, jobId }) => ({
        url: `/sources/${sourceId}/sync-jobs/${jobId}`,
        method: "GET",
      }),
      async onQueryStarted(_ref, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          if (!isActiveSyncJob(data.status)) {
            dispatch(sourcesApi.util.invalidateTags(["SourceList"]));
          }
        } catch (err: unknown) {
          // A job that is gone (its source deleted elsewhere): re-read the list.
          // Other failures are shown by the row and retried by its poll.
          if (isNotFound(err)) dispatch(sourcesApi.util.invalidateTags(["SourceList"]));
        }
      },
    }),

    updateSource: build.mutation<Source, { id: string; body: SourceUpdate }>({
      query: ({ id, body }) => ({
        url: `/sources/${id}`,
        method: "PATCH",
        data: body,
      }),
      invalidatesTags: (_result, _err, { id }) => [
        { type: "Source", id },
        "SourceList",
      ],
    }),

    reclassifySource: build.mutation<ReclassifySourceResult, string>({
      query: (id) => ({ url: `/sources/${id}/reclassify`, method: "POST" }),
      // Re-running the classifier rewrites suggested_* on the source's pending
      // lineups, so refresh the review queue. Sources themselves are unchanged.
      invalidatesTags: ["PendingLineups"],
    }),
  }),
});

export const {
  useGetSourcesQuery,
  useGetSourceQuery,
  useCreateSourceMutation,
  useDeleteSourceMutation,
  useSyncSourceMutation,
  useGetSyncJobQuery,
  useUpdateSourceMutation,
  useReclassifySourceMutation,
} = sourcesApi;

/** Reads a sync job from the cache without fetching or subscribing. */
export const useGetSyncJobQueryState = sourcesApi.endpoints.getSyncJob.useQueryState;
