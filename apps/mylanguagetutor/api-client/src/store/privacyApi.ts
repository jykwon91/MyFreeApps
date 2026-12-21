import { tutorBaseApi } from "./tutorBaseApi";
import type { Privacy } from "../types/tutor/privacy";

// How long transcripts are kept: the backend's own retention setting, so the copy can't drift from the purge.
const privacyApi = tutorBaseApi.injectEndpoints({
  endpoints: (build) => ({
    getPrivacy: build.query<Privacy, void>({
      query: () => ({ url: "/privacy", method: "GET" }),
    }),
  }),
});

export const { useGetPrivacyQuery } = privacyApi;
