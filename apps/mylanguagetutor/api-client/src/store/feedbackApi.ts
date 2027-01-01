import { tutorBaseApi } from "./tutorBaseApi";
import type { CorrectionReportArgs } from "../types/tutor/correction-report-args";

// Learner feedback on tutor output.
export const feedbackApi = tutorBaseApi.injectEndpoints({
  endpoints: (build) => ({
    reportCorrection: build.mutation<void, CorrectionReportArgs>({
      query: (body) => ({ url: "/feedback/corrections", method: "POST", data: body }),
    }),
  }),
});

export const { useReportCorrectionMutation } = feedbackApi;
