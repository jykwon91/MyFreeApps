import { tutorBaseApi } from "./tutorBaseApi";
import type { DataRetention } from "../types/tutor/data-retention";

// How long transcripts are kept: the backend's own retention setting, so the copy can't drift from the purge.
const dataRetentionApi = tutorBaseApi.injectEndpoints({
  endpoints: (build) => ({
    getDataRetention: build.query<DataRetention, void>({
      query: () => ({ url: "/data-retention", method: "GET" }),
    }),
  }),
});

export const { useGetDataRetentionQuery } = dataRetentionApi;
