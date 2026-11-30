import { baseApi } from "@platform/core/store/baseApi";
import type { CompleteOnboardingArgs } from "../types/tax-profile/CompleteOnboardingArgs";
import type { TaxProfile } from "../types/tax-profile/TaxProfile";

/** The open workspace's tax profile: any member may read it; only an owner or admin may finish onboarding. */
export const taxProfileApi = baseApi.enhanceEndpoints({ addTagTypes: ["TaxProfile"] }).injectEndpoints({
  endpoints: (build) => ({
    getTaxProfile: build.query<TaxProfile, void>({
      query: () => ({ url: "/tax-profile", method: "GET" }),
      providesTags: ["TaxProfile"],
    }),
    completeOnboarding: build.mutation<TaxProfile, CompleteOnboardingArgs>({
      query: (data) => ({ url: "/tax-profile/complete-onboarding", method: "POST", data }),
      // The answer is the finished profile, so whatever sends people to onboarding lets them go at once,
      // rather than after the refetch the tag starts.
      async onQueryStarted(_data, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(taxProfileApi.util.upsertQueryData("getTaxProfile", undefined, data));
        } catch {
          // The caller reports the failure, and the cache still holds the unfinished profile.
        }
      },
      invalidatesTags: ["TaxProfile"],
    }),
  }),
});

export const { useGetTaxProfileQuery, useCompleteOnboardingMutation } = taxProfileApi;
